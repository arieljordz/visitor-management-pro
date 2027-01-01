// What is in a backup, who may take one, and which files are refused.
import { randomBytes } from "crypto";
import { gzipSync } from "zlib";
import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/app";
import { createBackup } from "../src/services/backup/export";
import { backupFileName, EJSON, LIMITS, type Doc } from "../src/services/backup/format";
import { readBackup } from "../src/services/backup/read";
import { TABLES } from "../src/services/backup/tables";
import { createUser, loginAs, PASSWORD } from "./helpers/factory";
import { check, clearRestoreState, db, dump, edited, fillDatabase, linesOf, onDisk, settle, takeBackup, toFile } from "./helpers/backup";

beforeEach(clearRestoreState);
afterEach(() => vi.restoreAllMocks());

const download = (auth: Record<string, string>, password: unknown = PASSWORD) =>
  request(app)
    .post("/api/backup/download")
    .set(auth)
    .buffer(true)
    .parse((res, done) => {
      const parts: Buffer[] = [];
      res.on("data", (c: Buffer) => parts.push(c));
      res.on("end", () => done(null, Buffer.concat(parts)));
    })
    .send({ password });

const recordsOf = (file: Buffer) => linesOf(file).slice(1).map((l) => JSON.parse(l) as [string, Doc]);

describe("what is backed up", () => {
  it("covers every collection and field of the app, or leaves it out on purpose", () => {
    const LEFT_OUT = ["usertokens"];
    const models = Object.values(mongoose.models);
    expect(models.map((m) => m.collection.name).sort()).toEqual([...TABLES.map((t) => t.name), ...LEFT_OUT].sort());
    for (const table of TABLES) {
      const model = models.find((m) => m.collection.name === table.name)!;
      // A new field needs a rule in tables.ts, and a new format version if older files lack it.
      expect(Object.keys(table.schema.shape).sort()).toEqual(Object.keys(model.schema.paths).sort());
      const refs = Object.entries(model.schema.paths).filter(([, p]) => p.options.ref).map(([name]) => name);
      expect(Object.keys(table.refs).sort()).toEqual(refs.sort());
    }
  });

  it("writes a header, then every record with its exact types", async () => {
    await fillDatabase();
    const file = await takeBackup(true);
    const header = JSON.parse(linesOf(file)[0]);
    expect(header).toMatchObject({
      app: "visitor-management-pro", format: 1, adminLogins: true,
      counts: { sites: 1, users: 4, visitors: 3, appointments: 1, visits: 2 },
    });
    expect(Date.now() - Date.parse(header.createdAt)).toBeLessThan(60_000);

    const inFile: Record<string, Doc[]> = Object.fromEntries(TABLES.map((t) => [t.name, []]));
    for (const [name, record] of recordsOf(file)) inFile[name].push(record);
    expect(inFile).toEqual(await dump());
    expect(JSON.stringify(inFile.visitors)).toContain('"__v":{"$numberLong":"7"}');
    expect(JSON.stringify(inFile.visits)).toContain('"__v":{"$numberDouble":"3.0"}');
  });

  it("keeps decimals, big numbers and binary identical", () => {
    const { Decimal128, Long, Binary } = mongoose.mongo.BSON;
    const record = { a: Decimal128.fromString("10.10"), b: Long.fromString("9007199254740993"), c: new Binary(randomBytes(9)) };
    const text = EJSON.stringify(record, { relaxed: false });
    expect(EJSON.parse(text, { relaxed: false })).toEqual(record);
  });

  it("the download has no admin password and no invite links, but keeps staff logins", async () => {
    const { admin } = await fillDatabase();
    await createUser({ role: "admin", email: "second@example.com" });
    await settle();
    const res = await download(admin.auth);
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("application/gzip");
    expect(res.headers["cache-control"]).toContain("no-store");

    const users = recordsOf(res.body).filter(([name]) => name === "users").map(([, u]) => u);
    expect(users.filter((u) => u.role === "admin")).toHaveLength(2);
    for (const u of users) expect("password" in u).toBe(["desk@example.com", "host@example.com"].includes(u.email));
    expect(linesOf(res.body).join()).not.toContain("usertokens");
    await expect(readBackup(onDisk(res.body))).resolves.toMatchObject({ adminLogins: false });
  });

  it("reads one moment: changes made while it runs are not in the file", async () => {
    await fillDatabase();
    const before = await dump();
    const { stream } = await createBackup(mongoose.connection.getClient(), db(), { adminLogins: true });
    await db().collection("visits").deleteMany({});
    await db().collection("sites").updateMany({}, { $set: { name: "Changed" } });
    const parts: Buffer[] = [];
    for await (const part of stream) parts.push(part as Buffer);
    const records = recordsOf(Buffer.concat(parts));
    expect(records.filter(([n]) => n === "visits").map(([, r]) => r)).toEqual(before.visits);
    expect(records.filter(([n]) => n === "sites").map(([, r]) => r)).toEqual(before.sites);
  });

  it("breaks the connection when reading fails halfway", async () => {
    const { admin } = await fillDatabase();
    const proto = mongoose.mongo.Collection.prototype;
    const find = proto.find;
    vi.spyOn(proto, "find").mockImplementation(function (this: { collectionName: string }, ...args: unknown[]) {
      if (this.collectionName === "visits") throw new Error("disk failure");
      return find.apply(this as never, args as never);
    } as never);
    await expect(download(admin.auth)).rejects.toThrow(/aborted|hang up|ECONNRESET/);
  });

  it("names the file by local time", () => {
    expect(backupFileName(new Date(2027, 0, 5, 9, 7))).toBe("visitor-management-pro-2027-01-05-0907.jsonl.gz");
  });
});

describe("who may use it", () => {
  const ENDPOINTS = [
    ["get", "/api/backup/status"], ["post", "/api/backup/download"], ["post", "/api/backup/check"],
    ["post", "/api/backup/confirm"], ["post", "/api/backup/restore"],
  ] as const;

  it("refuses everyone but admins on every endpoint", async () => {
    const receptionist = await loginAs("receptionist");
    const host = await loginAs("host");
    for (const [method, url] of ENDPOINTS) {
      expect((await request(app)[method](url)).status).toBe(401);
      for (const { auth } of [receptionist, host]) {
        expect((await request(app)[method](url).set(auth).send({ password: PASSWORD, confirm: "RESTORE" })).status).toBe(403);
      }
    }
  });

  it("refuses a wrong or missing password, and a restore without a ticket", async () => {
    const { auth, token } = await loginAs("admin");
    expect((await download(auth, "wrong")).status).toBe(400);
    expect((await download(auth, "")).status).toBe(400);
    const wrong = await request(app).post("/api/backup/confirm").set(auth).send({ password: "wrong", confirm: "RESTORE" });
    expect(wrong.status).toBe(400);
    expect(wrong.body.errors).toEqual([{ field: "body.password", message: "Incorrect password" }]);
    const unconfirmed = await request(app).post("/api/backup/confirm").set(auth).send({ password: PASSWORD, confirm: "restore" });
    expect(unconfirmed.status).toBe(400);

    const file = await takeBackup();
    for (const ticket of ["", "nonsense", token]) {
      const res = await request(app).post("/api/backup/restore").set(auth).set("X-Restore-Ticket", ticket)
        .set("Content-Type", "application/gzip").send(file);
      expect(res.status).toBe(403);
    }
  });

  it("a restore ticket works only for the admin it was given to, and is not an access token", async () => {
    const one = await loginAs("admin");
    const two = await loginAs("admin");
    const res = await request(app).post("/api/backup/confirm").set(one.auth).send({ password: PASSWORD, confirm: "RESTORE" });
    const ticket = res.body.data.ticket;
    const other = await request(app).post("/api/backup/restore").set(two.auth).set("X-Restore-Ticket", ticket).send();
    expect(other.status).toBe(403);
    expect((await request(app).get("/api/users").set({ Authorization: `Bearer ${ticket}` })).status).toBe(401);
  });

  it("wrong passwords here count towards the sign-in limit", async () => {
    const { auth } = await loginAs("admin");
    process.env.NODE_ENV = "development"; // the limits are off in tests
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    try {
      for (let i = 0; i < 5; i++) expect((await download(auth, "wrong")).status).toBe(400);
      for (let i = 0; i < 5; i++) {
        const res = await request(app).post("/api/backup/confirm").set(auth).send({ password: "wrong", confirm: "RESTORE" });
        expect(res.status).toBe(400);
      }
      expect((await download(auth)).status).toBe(429);
      expect((await request(app).post("/api/auth/login").send({ email: "a@example.com", password: "x" })).status).toBe(429);
    } finally {
      process.env.NODE_ENV = "test";
    }
  });
});

describe("checking a file", () => {
  it("shows when it was made and the counts, and changes nothing", async () => {
    const { admin } = await fillDatabase();
    const file = await takeBackup();
    await db().collection("visits").deleteMany({});
    const before = await dump();
    const res = await check(admin.auth, file);
    expect(res.status).toBe(200);
    expect(res.body.data.createdAt).toBe(JSON.parse(linesOf(file)[0]).createdAt);
    expect(res.body.data.tables).toContainEqual({ name: "visits", now: 0, backup: 2 });
    expect(res.body.data.tables).toContainEqual({ name: "users", now: 4, backup: 4 });
    expect(await dump()).toEqual(before);
  });

  it("refuses files that are damaged, cut off, foreign, newer or inconsistent, with a clear message", async () => {
    const { admin } = await fillDatabase();
    const before = await dump();
    const good = await takeBackup();
    const lines = linesOf(good);
    const header = JSON.parse(lines[0]);
    const withHeader = (change: object) => toFile([JSON.stringify({ ...header, ...change }), ...lines.slice(1)]);
    const change = (table: string, fn: (record: Doc) => void) =>
      edited(good, (records) => {
        let changed = false;
        return records.map((line) => {
          const [name, record] = JSON.parse(line);
          if (name !== table || changed) return line;
          changed = true;
          fn(record);
          return JSON.stringify([name, record]);
        });
      });
    const flipped = Buffer.from(good);
    flipped[Math.floor(good.length / 2)] ^= 0xff;
    const visitor = (records: string[]) => records.find((l) => l.startsWith('["visitors"'))!;

    const bad: [string, Buffer, RegExp][] = [
      ["empty", Buffer.alloc(0), /empty/],
      ["not gzip", Buffer.from("hello, this is not a backup"), /not a backup of Visitor Management Pro/],
      ["gzip of something else", gzipSync("just text\n"), /not a backup of Visitor Management Pro/],
      ["gzip of nothing", gzipSync(""), /incomplete/],
      ["another app", withHeader({ app: "other-app" }), /not a backup of Visitor Management Pro/],
      ["newer version", withHeader({ format: 2, counts: "changed" }), /newer version/],
      ["bad header", withHeader({ createdAt: "yesterday" }), /damaged/],
      ["cut off", good.subarray(0, good.length - 40), /incomplete/],
      ["cut off in the last bytes", good.subarray(0, good.length - 4), /incomplete/],
      ["flipped bits", flipped, /damaged|incomplete/],
      ["last line cut, then zipped again", gzipSync(lines.join("\n")), /incomplete/],
      ["lines missing", edited(good, (r) => r.slice(0, -1), false), /fewer or more records/],
      ["broken JSON", edited(good, (r) => [...r, '["visits",{']), /Line \d+ of this file is damaged/],
      ["not a pair", edited(good, (r) => [...r, '{"visits":1}']), /Line \d+ of this file is damaged/],
      ["bad id", change("visitors", (r) => (r._id = { $oid: "xyz" })), /damaged/],
      ["unknown table", edited(good, (r) => [...r, '["payments",{"_id":1}]']), /a table this app does not have/],
      ["left-out table", edited(good, (r) => [...r, '["usertokens",{"_id":1}]']), /a table this app does not have/],
      ["wrong order", edited(good, (r) => [...r, visitor(r).replace(/"\$oid":"[0-9a-f]{24}"/, '"$oid":"0123456789abcdef01234567"')]), /out of order/],
      ["same record twice", edited(good, (r) => r.flatMap((l) => (l === visitor(r) ? [l, l] : [l]))), /in the file twice/],
      ["same email twice", edited(good, (r) => {
        const users = r.filter((l) => l.startsWith('["users"'));
        const copy = JSON.parse(users[1]);
        copy[1]._id.$oid = "0123456789abcdef01234567";
        return r.flatMap((l) => (l === users[1] ? [l, JSON.stringify(copy)] : [l]));
      }), /another record has the same email/],
      ["missing visitor", edited(good, (r) => r.filter((l) => !l.startsWith('["visitors"'))), /points to a record that is not in the file/],
      ["unknown role", change("users", (r) => (r.role = "owner")), /"role" is missing or not valid/],
      ["plain password", change("users", (r) => (r.password = "hunter2")), /"password" is missing or not valid/],
      ["no isActive", change("users", (r) => delete r.isActive), /"isActive" is missing/],
      ["text as date", change("visits", (r) => (r.createdAt = "2027-01-01")), /"createdAt" is missing or not valid/],
      ["query operator as value", change("visits", (r) => (r.purpose = { $gt: "" })), /"purpose" is missing or not valid|damaged/],
      ["unknown field", change("sites", (r) => (r.extra = true)), /a field this version of the app does not know/],
      ["no data", edited(good, () => []), /holds no data/],
      ["too long a line", change("sites", (r) => (r.name = "x".repeat(LIMITS.lineBytes))), /record that is too large/],
    ];
    for (const [what, file, message] of bad) {
      const res = await check(admin.auth, file);
      expect(res.status, what).toBe(400);
      expect(res.body.message, what).toMatch(message);
      expect(res.body.message, what).not.toMatch(/example\.com|hunter2/); // never the contents
    }
    expect(await dump()).toEqual(before);
  });

  it("limits the size of the upload and of what it unpacks to", async () => {
    const { auth } = await loginAs("admin");
    const file = onDisk(await takeBackup());
    await expect(readBackup(file, { limits: { ...LIMITS, uploadBytes: 50 } })).rejects.toMatchObject({ statusCode: 413 });
    await expect(readBackup(file, { limits: { ...LIMITS, unzippedBytes: 50 } })).rejects.toThrow(/holds more than/);
    const original = LIMITS.uploadBytes;
    LIMITS.uploadBytes = 100;
    try {
      const declared = await check(auth, randomBytes(500));
      expect(declared.status).toBe(413);
    } finally {
      LIMITS.uploadBytes = original;
    }
  });

  it("accepts an older file: fills in missing fields and runs the updates between the versions", async () => {
    await fillDatabase();
    const old = edited(await takeBackup(), (records) =>
      records.map((line) => {
        const [name, r] = JSON.parse(line);
        if (name === "sites") delete r.badgeLabelSize;
        if (name === "visits") for (const f of ["autoCheckedOut", "checkedOutBy"]) delete r[f];
        if (name === "appointments") {
          r.visitDate = r.scheduledAt;
          for (const f of ["scheduledAt", "decidedAt", "decidedBy"]) delete r[f];
        }
        return JSON.stringify([name, r]);
      }),
    );
    const seen: [string, Doc][] = [];
    await readBackup(onDisk(old), {
      formatVersion: 2, // as a future version of the app would read it
      upgrades: { 1: (table, { visitDate, ...r }) => (table === "appointments" ? { ...r, scheduledAt: visitDate } : r) },
      onRecord: (table, r) => void seen.push([table.name, r]),
    });
    const first = (name: string) => seen.find(([n]) => n === name)![1];
    expect(first("sites").badgeLabelSize).toBe("4x3");
    expect(first("visits")).toMatchObject({ autoCheckedOut: false, checkedOutBy: null });
    expect(first("appointments")).toMatchObject({ scheduledAt: new Date("2027-03-01T01:02:03.004Z"), decidedBy: null });
  });
});
