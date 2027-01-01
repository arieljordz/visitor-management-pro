// services/backup/read.ts
// Reads a backup file from start to end and checks all of it: that it is complete and ours, and
// every record's fields, ids, unique values and relations. Messages name the line and the
// field, never the contents.
import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { createGunzip } from "zlib";
import { AppError } from "../../middleware/error.middleware";
import {
  APP_ID,
  EJSON,
  FORMAT_VERSION,
  headerSchema,
  LIMITS,
  UPGRADES,
  type Doc,
  type Header,
  type Limits,
  type Upgrades,
} from "./format";
import { recordProblem, TABLES, type Table } from "./tables";

const refuse = (message: string) => new AppError(`${message} Nothing was changed.`, 400);
const CUT_OFF = "This file is incomplete: it was cut off, or its download did not finish.";
const DAMAGED = "This file is damaged and cannot be used.";
const NOT_OURS = "This is not a backup of Visitor Management Pro.";
const USE_COMMAND = "Use the restore command on the server instead (see the README).";

const mb = (bytes: number) => `${Math.floor(bytes / 1024 / 1024)} MB`;
export const tooLarge = (limits: Limits) =>
  new AppError(`This file is larger than ${mb(limits.uploadBytes)}. ${USE_COMMAND}`, 413);

export interface ReadOptions {
  limits?: Limits;
  onHeader?: (header: Header) => void;
  /** Called with each valid record, in file order. */
  onRecord?: (table: Table, record: Doc) => void | Promise<void>;
  /** Tests pass these to stand in for a future version of the app. */
  formatVersion?: number;
  upgrades?: Upgrades;
}

/** The file's lines, unzipped a piece at a time. */
async function* readLines(file: string, limits: Limits): AsyncGenerator<string> {
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const source = createReadStream(file);
  const gunzip = createGunzip();
  source.on("error", (err) => gunzip.destroy(err));
  source.pipe(gunzip);

  let parts: Buffer[] = [];
  let length = 0; // of the line being collected
  let total = 0;
  const add = (piece: Buffer) => {
    length += piece.length;
    if (length > limits.lineBytes) throw refuse("This file has a record that is too large.");
    parts.push(piece);
  };
  try {
    for await (const chunk of gunzip as AsyncIterable<Buffer>) {
      total += chunk.length;
      if (total > limits.unzippedBytes) {
        throw refuse(`This file holds more than ${mb(limits.unzippedBytes)} of data. ${USE_COMMAND}`);
      }
      let start = 0;
      for (let end = chunk.indexOf(10); end !== -1; end = chunk.indexOf(10, start)) {
        add(chunk.subarray(start, end));
        yield decoder.decode(Buffer.concat(parts));
        parts = [];
        length = 0;
        start = end + 1;
      }
      if (start < chunk.length) add(chunk.subarray(start));
    }
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code === "Z_BUF_ERROR") throw refuse(CUT_OFF);
    if (code === "Z_DATA_ERROR") throw refuse((err as Error).message === "incorrect header check" ? NOT_OURS : DAMAGED);
    if (code === "ERR_ENCODING_INVALID_ENCODED_DATA") throw refuse(DAMAGED);
    throw err;
  } finally {
    source.destroy();
    gunzip.destroy();
  }
  if (length > 0) throw refuse(CUT_OFF); // every line ends with a line break
}

const parseHeader = (line: string, formatVersion: number): Header => {
  let raw: { app?: unknown; format?: unknown } | null;
  try {
    raw = JSON.parse(line);
  } catch {
    throw refuse(NOT_OURS);
  }
  if (raw?.app !== APP_ID) throw refuse(NOT_OURS);
  // Before the other checks: a newer version may have changed the header too.
  if (typeof raw.format === "number" && raw.format > formatVersion) {
    throw refuse("This backup was made by a newer version of the app. Update the app first.");
  }
  const header = headerSchema.safeParse(raw);
  if (!header.success) throw refuse(DAMAGED);
  return header.data;
};

const parseRecord = (line: string, lineNo: number): [unknown, Doc] => {
  try {
    const row: unknown = EJSON.parse(line, { relaxed: false });
    if (Array.isArray(row) && row.length === 2 && typeof row[1] === "object" && row[1] !== null) {
      return row as [unknown, Doc];
    }
  } catch {
    // refused below
  }
  throw refuse(`Line ${lineNo} of this file is damaged.`);
};

/** Resolves with the header once the whole file has passed, or rejects with a message for the admin. */
export const readBackup = async (file: string, opts: ReadOptions = {}): Promise<Header> => {
  const { limits = LIMITS, formatVersion = FORMAT_VERSION, upgrades = UPGRADES } = opts;
  const { size } = await stat(file);
  if (size === 0) throw refuse("This file is empty.");
  if (size > limits.uploadBytes) throw tooLarge(limits);

  let header: Header | undefined;
  let lineNo = 0;
  let position = 0; // in TABLES: the file keeps their order, so a relation always points back
  const ids = new Map(TABLES.map((t) => [t.name, new Set<string>()]));
  const taken = new Map<string, Set<string>>();

  for await (const line of readLines(file, limits)) {
    lineNo++;
    if (!header) {
      header = parseHeader(line, formatVersion);
      opts.onHeader?.(header);
      continue;
    }

    const [name, original] = parseRecord(line, lineNo);
    const index = TABLES.findIndex((t) => t.name === name);
    if (index === -1) throw refuse(`Line ${lineNo} belongs to a table this app does not have.`);
    if (index < position) throw refuse(`Line ${lineNo} is out of order, so this file is damaged.`);
    position = index;
    const table = TABLES[index];
    const problem = (what: string) => refuse(`Line ${lineNo} (${table.name}): ${what}.`);

    let record = original;
    for (let v = header.format; v < formatVersion; v++) record = upgrades[v]?.(table.name, record) ?? record;
    for (const [field, value] of Object.entries(table.defaults())) {
      if (record[field] === undefined) record[field] = value;
    }

    const invalid = recordProblem(table, record);
    if (invalid) throw problem(invalid);

    const own = ids.get(table.name)!;
    const id = String(record._id);
    if (own.has(id)) throw problem("this record is in the file twice");
    own.add(id);

    for (const [label, valueOf] of Object.entries(table.unique)) {
      const value = valueOf(record);
      if (value === null) continue;
      const key = `${table.name}.${label}`;
      const seen = taken.get(key) ?? new Set<string>();
      taken.set(key, seen);
      if (seen.has(value)) throw problem(`another record has the same ${label}`);
      seen.add(value);
    }
    for (const [field, target] of Object.entries(table.refs)) {
      if (record[field] != null && !ids.get(target)!.has(String(record[field]))) {
        throw problem(`"${field}" points to a record that is not in the file`);
      }
    }
    await opts.onRecord?.(table, record);
  }

  if (!header) throw refuse(CUT_OFF);
  const { counts } = header;
  if (TABLES.some((t) => (counts[t.name] ?? 0) !== ids.get(t.name)!.size)) {
    throw refuse("This file has fewer or more records than it should, so it is damaged.");
  }
  if (ids.get("sites")!.size === 0) throw refuse("This backup holds no data.");
  return header;
};
