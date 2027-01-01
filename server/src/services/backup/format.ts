// services/backup/format.ts
// The backup file: gzipped JSON Lines. Line 1 is the header; every other line is
// [collection, record] in MongoDB's canonical Extended JSON, which keeps exact types
// (dates, ids, int/long/double, decimals, binary), so a record comes back identical.
import { mongo } from "mongoose";
import { z } from "zod";

export const { EJSON } = mongo.BSON;
export type Doc = mongo.BSON.Document;

export const APP_ID = "visitor-management-pro";

/** Raise this when a collection or field changes, and add the step from the old number to UPGRADES. */
export const FORMAT_VERSION = 1;

/** From each older format version: changes one record into the shape of the next version. */
export type Upgrades = Record<number, (table: string, record: Doc) => Doc>;
export const UPGRADES: Upgrades = {};

const MB = 1024 * 1024;

export interface Limits {
  /** The file as uploaded (gzipped). */
  uploadBytes: number;
  /** One record. Everything the app can save is far below this. */
  lineBytes: number;
  /** All of it, unzipped: stops a small file that unpacks into something huge. */
  unzippedBytes: number;
}
export const LIMITS: Limits = { uploadBytes: 50 * MB, lineBytes: 256 * 1024, unzippedBytes: 300 * MB };
/** For the server command, which is not bound by the web server's memory or time. */
export const COMMAND_LIMITS: Limits = { ...LIMITS, uploadBytes: Infinity, unzippedBytes: Infinity };

export const headerSchema = z.object({
  app: z.literal(APP_ID),
  format: z.number().int().min(1),
  createdAt: z.string().datetime(),
  /** True only for files from the server command: admin password hashes are included. */
  adminLogins: z.boolean(),
  /** Records per collection, so a file with missing lines is noticed. */
  counts: z.record(z.number().int().min(0)),
});
export type Header = z.infer<typeof headerSchema>;

/** visitor-management-pro-YYYY-MM-DD-HHmm.jsonl.gz, in this machine's local time. */
export const backupFileName = (at = new Date()) => {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${APP_ID}-${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}.jsonl.gz`;
};
