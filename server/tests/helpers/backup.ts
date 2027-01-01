// Shared by backup.test.ts and restore.test.ts. Everything runs on the in-memory test database.
import { mkdtempSync, rmSync, writeFileSync } from "fs";
import os from "os";
import path from "path";
import { gunzipSync, gzipSync } from "zlib";
import mongoose, { type mongo } from "mongoose";
import request from "supertest";
import { afterAll } from "vitest";
import app from "../../src/app";
import Appointment from "../../src/models/Appointment.model";
import Visitor from "../../src/models/Visitor.model";
import { createBackup } from "../../src/services/backup/export";
import { EJSON, type Doc } from "../../src/services/backup/format";
import { restoreState } from "../../src/services/backup/state";
import { TABLES } from "../../src/services/backup/tables";
import { createUser, insertVisit, loginAs, PASSWORD, testSite } from "./factory";

export const db = () => mongoose.connection.db as mongo.Db;

/** The test database does not wait for writes to be durable, and a snapshot only sees those that are. */
export const settle = () => db().collection("settle").insertOne({}, { writeConcern: { w: "majority" } });

/** The shared setup only empties the models' collections. */
export const clearRestoreState = async () => {
  for (const { name } of await db().listCollections().toArray()) {
    if (name === "restorestate") await db().collection(name).deleteMany({});
    if (name.startsWith("restoretmp_")) await db().dropCollection(name);
  }
  await restoreState();
};

/** Every record with its exact types, as text, so two moments can be compared. */
export const dump = async (from: mongo.Db = db()) => {
  const all: Record<string, Doc[]> = {};
  for (const { name } of TABLES) {
    const docs = await from.collection(name).find({}, { promoteValues: false }).sort({ _id: 1 }).toArray();
    all[name] = docs.map((d) => EJSON.serialize(d, { relaxed: false }) as Doc);
  }
  return all;
};

/** Restoring signs people out through this field, so it is the one expected difference. */
export const withoutTokenVersion = (all: Record<string, Doc[]>) => ({
  ...all,
  users: all.users.map(({ tokenVersion: _tv, ...user }) => user),
});

/** People of every role, one invited, and visits in several states. */
export const fillDatabase = async () => {
  const site = await testSite();
  const admin = await loginAs("admin", { email: "boss@example.com" });
  const receptionist = await loginAs("receptionist", { email: "desk@example.com" });
  const host = await loginAs("host", { email: "host@example.com" });
  await createUser({ role: "host", email: "invited@example.com", password: undefined });

  const visitor = await Visitor.create({
    firstname: "Zoë", lastname: "O'Neil 😀", email: "zoe@example.com", phone: "+63 917", siteId: site._id,
  });
  await Appointment.create({
    visitorId: visitor._id, hostId: host.user._id, createdBy: receptionist.user._id, siteId: site._id,
    purpose: "Pending request", scheduledAt: new Date("2027-03-01T01:02:03.004Z"),
  });
  const expected = await insertVisit({ siteId: site._id, hostId: host.user._id, status: "expected", expectedAt: new Date() });
  await insertVisit({
    siteId: site._id, hostId: admin.user._id, status: "checked_in", type: "walk_in", checkInAt: new Date(), visitor: { firstname: "On", lastname: "Site" },
  });
  // Types a plain JSON file would mix up.
  const { Long, Double } = mongoose.mongo.BSON;
  await db().collection("visitors").updateOne({ _id: visitor._id }, { $set: { __v: Long.fromNumber(7) } });
  await db().collection("visits").updateOne({ _id: expected._id }, { $set: { __v: new Double(3) } });
  await settle();
  return { site, admin, receptionist, host, visitor, expected };
};

export const takeBackup = async (adminLogins = false): Promise<Buffer> => {
  await settle();
  const { stream } = await createBackup(mongoose.connection.getClient(), db(), { adminLogins });
  const parts: Buffer[] = [];
  for await (const part of stream) parts.push(part as Buffer);
  return Buffer.concat(parts);
};

export const linesOf = (file: Buffer) => gunzipSync(file).toString("utf8").trimEnd().split("\n");
export const toFile = (lines: string[]) => gzipSync(lines.join("\n") + "\n");

/** A backup with some lines changed; `fixCounts` keeps the header right, to test the other checks. */
export const edited = (file: Buffer, change: (lines: string[]) => string[], fixCounts = true) => {
  const [head, ...records] = linesOf(file);
  const lines = change(records);
  const header = JSON.parse(head);
  if (fixCounts) {
    header.counts = Object.fromEntries(
      TABLES.map((t) => [t.name, lines.filter((l) => l.startsWith(`["${t.name}"`)).length]),
    );
  }
  return toFile([JSON.stringify(header), ...lines]);
};

const dir = mkdtempSync(path.join(os.tmpdir(), "vmp-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
let files = 0;
export const onDisk = (content: Buffer) => {
  const file = path.join(dir, `${++files}.jsonl.gz`);
  writeFileSync(file, content);
  return file;
};
export const tempDir = dir;

type Auth = { Authorization: string };
const upload = (url: string, auth: Auth, file: Buffer) =>
  request(app).post(url).set(auth).set("Content-Type", "application/gzip").send(file);

export const check = (auth: Auth, file: Buffer) => upload("/api/backup/check", auth, file);

export const getTicket = async (auth: Auth) => {
  const res = await request(app).post("/api/backup/confirm").set(auth).send({ password: PASSWORD, confirm: "RESTORE" });
  if (res.status !== 200) throw new Error(`no ticket: ${res.status} ${res.body.message}`);
  return res.body.data.ticket as string;
};

export const sendRestore = (auth: Auth, file: Buffer, ticket: string) =>
  upload("/api/backup/restore", auth, file).set("X-Restore-Ticket", ticket);

/** The whole restore through the API, until it has ended. */
export const restoreThroughApi = async (auth: Auth, file: Buffer) => {
  const res = await sendRestore(auth, file, await getTicket(auth));
  if (res.status !== 202) throw new Error(`not started: ${res.status} ${res.body.message}`);
  for (let i = 0; i < 300; i++) {
    const { body } = await request(app).get("/api/backup/status").set(auth);
    if (body.data?.last?.id === res.body.data.id && !body.data.running) return body.data.last as { ok: boolean; message: string };
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("the restore did not end");
};
