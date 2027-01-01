// scripts/restore.ts
// Brings a backup back into a NEW, empty database, for example after losing everything.
//   npm run restore -- <file> <new database>
// <new database> is a name on the server in MONGODB_URI, or a whole mongodb:// address with a
// database name in it. It refuses a database that has anything in it. To replace the data of the
// running app, use Backup in the app instead.
import { randomUUID } from "crypto";
import path from "path";
import { mongo } from "mongoose";
import { env } from "../config/env";
import { COMMAND_LIMITS } from "../services/backup/format";
import { readBackup } from "../services/backup/read";
import { startRestore } from "../services/backup/restore";

const hostOf = (uri: string) => uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];

async function main() {
  const [file, target] = process.argv.slice(2);
  if (!file || !target) {
    console.error("Usage: npm run restore -- <file> <new database>");
    process.exitCode = 1;
    return;
  }
  const isAddress = /^mongodb(\+srv)?:\/\//.test(target);
  const uri = isAddress ? target : env.MONGODB_URI;
  const name = isAddress ? /^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/.exec(target)?.[1] : target;
  if (!name || !/^[\w-]{1,38}$/.test(name) || ["admin", "local", "config"].includes(name)) {
    console.error("Give the new database a name of letters, digits, - and _ (at most 38).");
    process.exitCode = 1;
    return;
  }

  const client = new mongo.MongoClient(uri);
  try {
    // The whole file first: a bad one must not leave a half-made database.
    const source = path.resolve(file);
    const { adminLogins } = await readBackup(source, { limits: COMMAND_LIMITS });
    await client.connect();
    const db = client.db(name);
    const found = await db.listCollections({}, { nameOnly: true }).toArray();
    if (found.length) {
      throw new Error(`The database "${name}" is not empty, so nothing was restored. Choose a new name.`);
    }
    console.log(`Restoring into "${name}" on ${hostOf(uri)} ...`);
    const { finished } = await startRestore(db, randomUUID(), source, { limits: COMMAND_LIMITS, keepAdminPasswords: true });
    const { ok, message, header } = await finished;
    if (!ok) throw new Error(message);

    console.log(Object.entries(header!.counts).map(([table, n]) => `  ${table}: ${n}`).join("\n"));
    console.log(`Done. To use it, put the database name "${name}" in MONGODB_URI and restart the server.`);
    console.log(
      adminLogins
        ? "Everyone signs in with the password they had."
        : 'This file came from the app, without admin passwords: admins use "Forgot password" first, which needs working email.',
    );
  } catch (err) {
    console.error(`Restore failed: ${(err as Error).message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

void main();
