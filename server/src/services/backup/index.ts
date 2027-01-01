// services/backup/index.ts
// What the admin's Backup page uses. The server commands (scripts/backup.ts, scripts/restore.ts)
// use the same parts.
import { randomUUID } from "crypto";
import { mkdtemp, open, readdir, rm, stat } from "fs/promises";
import os from "os";
import path from "path";
import type { Readable } from "stream";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { env } from "../../config/env";
import { AppError } from "../../middleware/error.middleware";
import User from "../../models/User.model";
import { logger } from "../../utils/logger";
import { createBackup } from "./export";
import { LIMITS } from "./format";
import { readBackup, tooLarge } from "./read";
import { startRestore } from "./restore";
import { recover, restoreState } from "./state";
import { TABLES } from "./tables";

const connection = () => {
  const { db } = mongoose.connection;
  if (!db) throw new AppError("The database is not available. Try again in a minute.", 503);
  return { db, client: mongoose.connection.getClient() };
};

// ---------------- Password check ----------------

/** A 400 on the field, not a 401: the admin is signed in, and a 401 would sign them out. */
export const confirmPassword = async (userId: string, password: string): Promise<void> => {
  const user = await User.findById(userId).select("+password");
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError("Incorrect password", 400, [{ field: "body.password", message: "Incorrect password" }]);
  }
};

/** Its own key, so a ticket cannot be used as an access token or the other way round. */
const TICKET_KEY = `${env.JWT_SECRET}:restore-ticket`;

/** Stands for a correct password on the upload that follows: five minutes, one restore. */
export const issueTicket = (userId: string) =>
  jwt.sign({ id: userId }, TICKET_KEY, { expiresIn: "5m", jwtid: randomUUID() });

/** Returns the id of the restore this ticket allows. */
export const checkTicket = (ticket: string | undefined, userId: string): string => {
  try {
    const payload = jwt.verify(ticket ?? "", TICKET_KEY) as jwt.JwtPayload;
    if (payload.id === userId && payload.jti) return payload.jti;
  } catch {
    // refused below
  }
  throw new AppError("Enter your password again to restore a backup.", 403);
};

// ---------------- Uploads ----------------

const UPLOAD_PREFIX = "vmp-restore-";

export interface Upload {
  file: string;
  remove: () => Promise<void>;
}

/** Saves the request body to a private temporary file, so nothing large stays in memory. */
export const saveUpload = async (body: Readable, declaredBytes: number): Promise<Upload> => {
  if (declaredBytes > LIMITS.uploadBytes) throw tooLarge(LIMITS);
  const dir = await mkdtemp(path.join(os.tmpdir(), UPLOAD_PREFIX));
  const remove = () =>
    rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => logger.error("An uploaded backup could not be deleted"));
  const file = path.join(dir, "upload.jsonl.gz");
  try {
    const handle = await open(file, "wx", 0o600);
    let size = 0;
    try {
      for await (const chunk of body as AsyncIterable<Buffer>) {
        size += chunk.length;
        // Too much is read but not kept: closing early would hide the message from the browser.
        if (size <= LIMITS.uploadBytes) await handle.writeFile(chunk);
      }
    } catch {
      throw new AppError("The upload was interrupted. Nothing was changed.", 400);
    } finally {
      await handle.close();
    }
    if (size > LIMITS.uploadBytes) throw tooLarge(LIMITS);
    return { file, remove };
  } catch (err) {
    await remove();
    throw err;
  }
};

/** Uploads left behind by a server that stopped; they hold personal data. */
export const removeOldUploads = async (): Promise<void> => {
  for (const name of await readdir(os.tmpdir())) {
    if (!name.startsWith(UPLOAD_PREFIX)) continue;
    const dir = path.join(os.tmpdir(), name);
    const { mtimeMs } = await stat(dir);
    if (Date.now() - mtimeMs > 3_600_000) await rm(dir, { recursive: true, force: true });
  }
};

// ---------------- Backup and restore ----------------

export const downloadBackup = () => {
  const { client, db } = connection();
  return createBackup(client, db, { adminLogins: false });
};

/** Reads and checks a whole file without changing anything. */
export const checkBackup = async (file: string) => {
  const { db } = connection();
  const header = await readBackup(file);
  const tables = [];
  for (const { name } of TABLES) {
    tables.push({ name, now: await db.collection(name).countDocuments(), backup: header.counts[name] ?? 0 });
  }
  return { createdAt: header.createdAt, tables };
};

/** Starts the restore in the background and removes the upload afterwards. */
export const restoreBackup = async (id: string, upload: Upload) => {
  const { finished } = await startRestore(connection().db, id, upload.file);
  return { id, finished: finished.finally(upload.remove) };
};

export const backupStatus = async () => {
  const { phase, done, total, last } = await restoreState();
  return { running: phase !== null, phase, done, total, last };
};

// ---------------- After a server stopped ----------------

const RECOVER_EVERY_MS = 15_000;

/** Before accepting requests: finish or remove what an interrupted restore left. */
export const recoverAtStartup = async (): Promise<void> => {
  await recover(connection().db, { startup: true });
  await removeOldUploads().catch(() => undefined);
  await restoreState();
};

/** Then keeps looking, for a restore whose server stops while this one runs. */
export const watchRestores = () =>
  setInterval(() => {
    const { db } = mongoose.connection;
    if (!db) return;
    recover(db, { startup: false }).catch((err) =>
      logger.error("Could not check for an interrupted restore", { name: (err as Error).name }),
    );
  }, RECOVER_EVERY_MS).unref();
