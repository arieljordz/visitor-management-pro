// services/backup/state.ts
// The restore lock and the swap. Both live in the database, because more than one server can
// use it (Render and a local one).
//
//   lock (loading) → temporary collections are filled; nobody's data has changed
//   lock (ready)   → everything is loaded; from here the restore is always finished, never undone
//   no lock        → normal; "last" tells how the last restore ended
//
// A server that stops leaves the lock behind. `recover` then finishes the swap ("ready") or
// removes the temporary collections ("loading").
import mongoose, { type mongo } from "mongoose";
import { AppError } from "../../middleware/error.middleware";
import { logger } from "../../utils/logger";

export const RESTORING_MESSAGE = "A backup is being restored. Try again in a minute.";
export const restoring = () => new AppError(RESTORING_MESSAGE, 503);

const STATE = "restorestate";
const TEMP_PREFIX = "restoretmp_";
/** A running restore renews its lock every 2 seconds; after this long without, its server is gone. */
export const HEARTBEAT_MS = 2000;
const STALE_MS = 30_000;

export type Phase = "loading" | "ready";

interface StateDoc {
  _id: "lock" | "last";
  /** Of the restore. */
  id: string;
  phase?: Phase;
  done?: number;
  total?: number;
  ok?: boolean;
  message?: string;
  finishedAt?: Date;
  /** Id of the last restore that succeeded: open devices reload when it changes. */
  version?: string;
}

const majority = { writeConcern: { w: "majority" as const } };
const stateOf = (db: mongo.Db) => db.collection<StateDoc>(STATE, majority);
const errorCode = (err: unknown) => (err as { code?: number }).code;

export const tempName = (id: string, table: string) => `${TEMP_PREFIX}${id}_${table}`;

// ---------------- The lock ----------------

/** Only one restore at a time: the fixed _id lets the database refuse a second lock. */
export const acquireLock = async (db: mongo.Db, id: string): Promise<void> => {
  if (await stateOf(db).findOne({ _id: "last", id })) {
    throw new AppError("Enter your password again to start another restore.", 403); // one password check, one restore
  }
  try {
    await stateOf(db).updateOne(
      { _id: "lock", id },
      [{ $set: { phase: "loading", done: 0, total: 0, heartbeatAt: "$$NOW" } }],
      { upsert: true },
    );
  } catch (err) {
    if (errorCode(err) === 11000) throw restoring();
    throw err;
  }
};

/** The database's clock is used throughout, so servers with different clocks agree. */
export const heartbeat = (db: mongo.Db, id: string, done: number, total: number) =>
  stateOf(db).updateOne({ _id: "lock", id }, [{ $set: { done, total, heartbeatAt: "$$NOW" } }]);

/** The point of no return. Fails if another server took this restore for dead and removed it. */
export const markReady = async (db: mongo.Db, id: string): Promise<void> => {
  const { matchedCount } = await stateOf(db).updateOne({ _id: "lock", id, phase: "loading" }, { $set: { phase: "ready" } });
  if (matchedCount !== 1) throw new AppError("The restore took too long to answer and was stopped. Nothing was changed.", 503);
};

const saveResult = (db: mongo.Db, id: string, ok: boolean, message: string) =>
  stateOf(db).updateOne(
    { _id: "last" },
    { $set: { id, ok, message, finishedAt: new Date(), ...(ok ? { version: id } : {}) } },
    { upsert: true },
  );

const tempCollections = async (db: mongo.Db) =>
  (await db.listCollections({ name: { $regex: `^${TEMP_PREFIX}` } }, { nameOnly: true }).toArray()).map((c) => c.name);

const drop = async (db: mongo.Db, names: string[]) => {
  for (const name of names) {
    await db.dropCollection(name).catch((err) => {
      if (errorCode(err) !== 26) throw err; // 26: already gone
    });
  }
};

/** Ends a restore that changed nothing. */
export const abandon = async (db: mongo.Db, id: string, message: string): Promise<void> => {
  await drop(db, (await tempCollections(db)).filter((name) => name.startsWith(tempName(id, ""))));
  await saveResult(db, id, false, message);
  await stateOf(db).deleteOne({ _id: "lock", id, phase: "loading" });
};

/**
 * Puts the loaded collections in place of the real ones. Each rename replaces its target in one
 * step, indexes included, so no collection is ever missing. Every step can be repeated, by this
 * server or another, so an interrupted swap is simply run again.
 */
export const swapIn = async (db: mongo.Db, id: string): Promise<void> => {
  const prefix = tempName(id, "");
  for (const name of (await tempCollections(db)).filter((n) => n.startsWith(prefix))) {
    try {
      await db.collection(name).rename(name.slice(prefix.length), { dropTarget: true });
    } catch (err) {
      if (errorCode(err) !== 26) throw err; // 26, not found: another server has just done this one
    }
  }
  await db.collection("usertokens", majority).deleteMany({}); // open invite and reset links
  await saveResult(db, id, true, "The backup was restored.");
  await stateOf(db).deleteOne({ _id: "lock", id });
};

/**
 * Cleans up after a server that stopped during a restore. At startup a "ready" restore is
 * finished at once; later calls leave it alone while its own server is still working on it.
 */
export const recover = async (db: mongo.Db, opts: { startup: boolean }): Promise<void> => {
  const temp = await tempCollections(db); // before the lock is read, so a restore starting now is not touched
  const lock = await stateOf(db).findOne({ _id: "lock" });
  const isStale = { $expr: { $lt: ["$heartbeatAt", { $subtract: ["$$NOW", STALE_MS] }] } };
  const stale = !!lock && !!(await stateOf(db).findOne({ _id: "lock", id: lock.id, ...isStale }));

  if (lock?.phase === "ready" && (opts.startup || stale)) {
    logger.warn("Finishing an interrupted restore");
    await swapIn(db, lock.id);
    return;
  }
  if (lock?.phase === "loading" && stale) {
    const { deletedCount } = await stateOf(db).deleteOne({ _id: "lock", id: lock.id, phase: "loading", ...isStale });
    if (!deletedCount) return; // it moved on after all
    logger.warn("Removing an interrupted restore");
    await saveResult(db, lock.id, false, "The server stopped during the restore. Nothing was changed.");
    await drop(db, temp);
    return;
  }
  const active = lock && tempName(lock.id, "");
  await drop(db, temp.filter((name) => !active || !name.startsWith(active)));
};

/** For scripts that change data. */
export const assertNoRestore = async (db: mongo.Db | undefined): Promise<void> => {
  if (db && (await stateOf(db).findOne({ _id: "lock" }))) throw restoring();
};

// ---------------- What this server knows ----------------

export interface RestoreState {
  phase: Phase | null;
  done: number;
  total: number;
  version: string;
  last: { id: string; ok: boolean; message: string; finishedAt: Date } | null;
}

let known: RestoreState = { phase: null, done: 0, total: 0, version: "none", last: null };
let readAt = 0;

/** From the database, or from memory when that was read less than `maxAgeMs` ago. */
export const restoreState = async (maxAgeMs = 0): Promise<RestoreState> => {
  if (maxAgeMs && Date.now() - readAt < maxAgeMs) return known;
  const { db } = mongoose.connection;
  if (!db || mongoose.connection.readyState !== mongoose.ConnectionStates.connected) return known;
  const docs = await stateOf(db).find({}, { readPreference: "primary" }).toArray();
  const lock = docs.find((d) => d._id === "lock");
  const last = docs.find((d) => d._id === "last");
  const current: RestoreState = {
    phase: lock?.phase ?? null,
    done: lock?.done ?? 0,
    total: lock?.total ?? 0,
    version: last?.version ?? "none",
    last: last ? { id: last.id, ok: !!last.ok, message: last.message ?? "", finishedAt: last.finishedAt! } : null,
  };
  known = current;
  readAt = Date.now();
  return current;
};

/** Without waiting for the database, for the health check. Looks it up for the next call. */
export const knownVersion = (): string => {
  void restoreState(5000).catch(() => undefined);
  return known.version;
};

// Writes running on this server. A restore waits for them, so none lands in the restored data.
let writes = 0;
export const runningWrites = () => writes;

/**
 * Registers a write, or refuses it while a restore runs. Registering comes first: a restore
 * that starts in between either sees this write or is seen by it. Call the result when done.
 */
export const beginWrite = async (): Promise<() => void> => {
  let open = true;
  writes++;
  const end = () => {
    if (open) writes--;
    open = false;
  };
  try {
    if ((await restoreState()).phase) throw restoring();
    return end;
  } catch (err) {
    end();
    throw err;
  }
};
