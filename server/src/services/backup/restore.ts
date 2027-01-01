// services/backup/restore.ts
// Replaces all data with a backup: loads the file into temporary collections while checking it,
// then swaps them in (state.ts). Until the swap, nothing real has changed.
import { mongo } from "mongoose";
import { AppError } from "../../middleware/error.middleware";
import { env } from "../../config/env";
import { logger } from "../../utils/logger";
import type { Doc, Header, Limits } from "./format";
import { readBackup } from "./read";
import { abandon, acquireLock, heartbeat, HEARTBEAT_MS, markReady, restoreState, runningWrites, swapIn, tempName } from "./state";
import { TABLES } from "./tables";

const { Int32 } = mongo.BSON;
const BATCH = 500;
const DRAIN_MS = 30_000;
/** Time for other servers' requests that passed their check just before the lock was taken. */
const OTHER_SERVERS_MS = env.isTest ? 0 : 3000;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const waitForWrites = async () => {
  await sleep(OTHER_SERVERS_MS);
  for (const end = Date.now() + DRAIN_MS; runningWrites() > 0; await sleep(50)) {
    if (Date.now() > end) throw new AppError("The server is too busy to start a restore. Nothing was changed. Try again.", 503);
  }
};

/**
 * Decides what becomes of each account. Current admins are kept exactly as they are; an account
 * in the file with the same id or email is that admin. Everyone else comes from the file and is
 * signed out.
 */
const accountRules = (currentAdmins: Doc[], opts: { keepAdminPasswords: boolean }) => {
  const byId = new Map(currentAdmins.map((a) => [String(a._id), a]));
  const byEmail = new Map(currentAdmins.map((a) => [String(a.email), a]));
  /** Ids from the file that belong to a current admin with another id. */
  const sameAs = new Map<string, Doc>();
  const siteFromFile = new Map<string, unknown>();
  // Seconds since 2024: above every earlier number, so no old session works again, even for an
  // account that was gone for a while.
  const tokenVersion = new Int32(Math.floor(Date.now() / 1000) - 1_704_067_200);

  return {
    /** The account to load, or null when a current admin takes its place. */
    fromFile(user: Doc): Doc | null {
      const admin = byId.get(String(user._id)) ?? byEmail.get(user.email);
      if (admin) {
        siteFromFile.set(String(admin._id), user.siteId);
        if (String(admin._id) !== String(user._id)) sameAs.set(String(user._id), admin);
        return null;
      }
      const restored: Doc = { ...user, tokenVersion };
      if (user.role === "admin" && !opts.keepAdminPasswords) delete restored.password;
      return restored;
    },
    /** The current admins. Only a site that the backup does not have is replaced. */
    admins(sites: Map<string, unknown>): Doc[] {
      return currentAdmins.map((a) =>
        sites.has(String(a.siteId)) ? a : { ...a, siteId: siteFromFile.get(String(a._id)) ?? [...sites.values()][0] },
      );
    },
    idFor: (id: unknown) => sameAs.get(String(id))?._id ?? id,
  };
};

interface LoadOptions {
  limits?: Limits;
  keepAdminPasswords: boolean;
  onProgress: (done: number, total: number) => void;
}

const load = async (db: mongo.Db, id: string, file: string, opts: LoadOptions): Promise<Header> => {
  // Indexes first: they travel with the collection in the swap, and refuse duplicates while loading.
  for (const { name, indexes } of TABLES) {
    const temp = await db.createCollection(tempName(id, name));
    for (const [fields, options] of indexes) {
      await temp.createIndex(fields as mongo.IndexSpecification, options as mongo.CreateIndexesOptions);
    }
  }

  const currentAdmins = await db.collection<Doc>("users").find({ role: "admin" }, { promoteValues: false }).toArray();
  const accounts = accountRules(currentAdmins, opts);
  const sites = new Map<string, unknown>();
  let batch: Doc[] = [];
  let batchTable = "";
  let done = 0;
  let total = 0;

  const flush = async () => {
    if (!batch.length) return;
    await db.collection(tempName(id, batchTable), { writeConcern: { w: "majority" } }).insertMany(batch);
    batch = [];
  };

  const header = await readBackup(file, {
    limits: opts.limits,
    onHeader: ({ counts }) => {
      total = TABLES.reduce((sum, t) => sum + (counts[t.name] ?? 0), 0);
    },
    onRecord: async (table, record) => {
      if (table.name !== batchTable || batch.length >= BATCH) {
        await flush();
        batchTable = table.name;
      }
      if (table.name === "sites") sites.set(String(record._id), record._id);
      let row: Doc | null = record;
      if (table.name === "users") row = accounts.fromFile(record);
      for (const [field, target] of Object.entries(table.refs)) {
        if (target === "users" && record[field] != null) record[field] = accounts.idFor(record[field]);
      }
      if (row) batch.push(row);
      opts.onProgress(++done, total);
    },
  });
  await flush();

  batchTable = "users";
  batch = accounts.admins(sites);
  await flush();
  return header;
};

export interface RestoreOptions {
  limits?: Limits;
  /** Only for the server command, into an empty database. */
  keepAdminPasswords?: boolean;
}

/**
 * Takes the lock (or refuses, if another restore runs) and resolves; the work then goes on in
 * `finished`, which never rejects. Its result is also saved for `GET /backup/status`.
 */
export const startRestore = async (db: mongo.Db, id: string, file: string, opts: RestoreOptions = {}) => {
  await acquireLock(db, id);
  const progress = { done: 0, total: 0 };
  // Keeps the lock, and tells every device how far it is.
  const timer = setInterval(() => {
    heartbeat(db, id, progress.done, progress.total).catch(() => undefined); // a longer gap ends in `recover`
  }, HEARTBEAT_MS);

  const run = async (): Promise<{ ok: boolean; message: string; header?: Header }> => {
    let ready = false;
    try {
      await restoreState().catch(() => undefined);
      await waitForWrites();
      const header = await load(db, id, file, {
        limits: opts.limits,
        keepAdminPasswords: !!opts.keepAdminPasswords,
        onProgress: (done, total) => Object.assign(progress, { done, total }),
      });
      await markReady(db, id);
      ready = true;
      await restoreState().catch(() => undefined); // requests now wait for the swap
      await swapIn(db, id);
      logger.info("Backup restored", { records: progress.done });
      return { ok: true, message: "The backup was restored.", header };
    } catch (err) {
      // The code only: a database message can quote the record.
      if (!(err instanceof AppError)) {
        logger.error("Restore failed", { ready, name: (err as Error).name, code: (err as { code?: unknown }).code });
      }
      if (ready) return { ok: false, message: "The restore was interrupted and will finish by itself." };
      const message = err instanceof AppError ? err.message : "The restore failed. Nothing was changed.";
      await abandon(db, id, message).catch(() => undefined); // if this fails too, `recover` cleans up
      return { ok: false, message };
    } finally {
      clearInterval(timer);
      await restoreState().catch(() => undefined);
    }
  };
  return { finished: run() };
};
