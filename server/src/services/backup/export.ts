// services/backup/export.ts
// Writes a backup as a stream, read from one snapshot so that changes made meanwhile cannot
// leave half of an appointment-and-visit pair in the file.
import { Readable } from "stream";
import { createGzip, type Gzip } from "zlib";
import { mongo } from "mongoose";
import { logger } from "../../utils/logger";
import { APP_ID, EJSON, FORMAT_VERSION, type Doc, type Header } from "./format";
import { recordProblem, TABLES } from "./tables";

/** A collection created or swapped a moment ago cannot be read from a snapshot yet. */
const SNAPSHOT_UNAVAILABLE = 246;
const CHUNK = 64 * 1024;

const openSnapshot = async (client: mongo.MongoClient, db: mongo.Db) => {
  for (let attempt = 1; ; attempt++) {
    const session = client.startSession({ snapshot: true });
    try {
      // The first read fixes the moment; every later one in this session sees the same data.
      const counts: Record<string, number> = {};
      for (const { name } of TABLES) counts[name] = await db.collection(name).countDocuments({}, { session });
      return { session, counts };
    } catch (err) {
      await session.endSession();
      if ((err as { code?: number }).code !== SNAPSHOT_UNAVAILABLE || attempt >= 5) throw err;
      await new Promise((resolve) => setTimeout(resolve, 200 * attempt));
    }
  }
};

/**
 * `adminLogins: false` (the download) leaves out every admin's password hash.
 * Rejects before the first byte if the database cannot be read. An error after that makes the
 * stream fail, so whoever pipes it must break the connection instead of ending it.
 */
export const createBackup = async (
  client: mongo.MongoClient,
  db: mongo.Db,
  opts: { adminLogins: boolean },
): Promise<{ header: Header; stream: Gzip }> => {
  const { session, counts } = await openSnapshot(client, db);
  const header: Header = {
    app: APP_ID,
    format: FORMAT_VERSION,
    createdAt: new Date().toISOString(),
    adminLogins: opts.adminLogins,
    counts,
  };

  async function* lines() {
    let text = JSON.stringify(header) + "\n";
    for (const table of TABLES) {
      // promoteValues: false keeps int, long and double apart.
      const cursor = db.collection<Doc>(table.name).find({}, { session, promoteValues: false }).sort({ _id: 1 });
      for await (const record of cursor) {
        if (table.name === "users" && !opts.adminLogins && record.role === "admin") delete record.password;
        const problem = recordProblem(table, record);
        // Still included: better in the file than lost. The id and field are enough to fix it.
        if (problem) {
          logger.warn("A restore would refuse this record", { table: table.name, id: String(record._id), problem });
        }
        text += EJSON.stringify([table.name, record], { relaxed: false }) + "\n";
        // Zipping each record by itself would be many times slower.
        if (text.length >= CHUNK) {
          yield text;
          text = "";
        }
      }
    }
    yield text;
  }

  const source = Readable.from(lines());
  const stream = createGzip();
  source.on("error", (err) => stream.destroy(err));
  source.on("close", () => void session.endSession());
  stream.on("close", () => source.destroy()); // the receiver went away: stop reading
  source.pipe(stream);
  return { header, stream };
};
