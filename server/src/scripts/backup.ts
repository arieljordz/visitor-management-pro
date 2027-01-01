// scripts/backup.ts
// Saves everything in the database (MONGODB_URI) to server/backups/, which git ignores.
//   npm run backup                # or: npm run backup -- <another folder>
// Unlike the download in the app, this file includes the admins' password hashes, so that it can
// bring back a lost database on its own. It only reads. Keep the file somewhere safe.
import { createWriteStream } from "fs";
import { access, mkdir, rename, rm } from "fs/promises";
import path from "path";
import { pipeline } from "stream/promises";
import { mongo } from "mongoose";
import { env } from "../config/env";
import { createBackup } from "../services/backup/export";
import { backupFileName, COMMAND_LIMITS } from "../services/backup/format";
import { readBackup } from "../services/backup/read";

const FOLDER = path.resolve(process.argv[2] ?? path.join(__dirname, "../../backups"));
const hostOf = (uri: string) => uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];

async function main() {
  const file = path.join(FOLDER, backupFileName());
  const partial = `${file}.partial`;
  // A plain client, not mongoose: nothing is created or indexed by connecting.
  const client = new mongo.MongoClient(env.MONGODB_URI);
  try {
    await mkdir(FOLDER, { recursive: true });
    if (await access(file).then(() => true, () => false)) throw new Error("A backup from this minute already exists. Try again in a minute.");
    await client.connect();
    const db = client.db();
    console.log(`Backing up ${hostOf(env.MONGODB_URI)} (database "${db.databaseName}") ...`);
    const { header, stream } = await createBackup(client, db, { adminLogins: true });
    await pipeline(stream, createWriteStream(partial, { mode: 0o600, flush: true }));
    await rename(partial, file);
    console.log(`Saved ${file}`);
    console.log(Object.entries(header.counts).map(([name, n]) => `  ${name}: ${n}`).join("\n"));
    await readBackup(file, { limits: COMMAND_LIMITS }).then(
      () => console.log("Checked: this file can be restored."),
      (err: Error) => {
        console.error(`Warning: the file is complete, but a restore would refuse it: ${err.message}`);
        process.exitCode = 1;
      },
    );
    console.log("It holds personal data and password hashes: keep it private.");
  } catch (err) {
    await rm(partial, { force: true });
    console.error(`Backup failed: ${(err as Error).message}`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

void main();
