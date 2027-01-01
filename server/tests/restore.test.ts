// Restoring: everything comes back, admins stay, failures change nothing, interruptions are finished.
import { execFile, spawn } from "child_process";
import { mkdirSync, readdirSync } from "fs";
import path from "path";
import { promisify } from "util";
import mongoose from "mongoose";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/app";
import User from "../src/models/User.model";
import UserToken from "../src/models/UserToken.model";
import { issueToken } from "../src/services/userToken.service";
import { startRestore } from "../src/services/backup/restore";
import { acquireLock, recover, restoreState, RESTORING_MESSAGE, tempName } from "../src/services/backup/state";
import { createUser, loginAs, PASSWORD, refreshCookie } from "./helpers/factory";
import {
  clearRestoreState, db, dump, edited, fillDatabase, getTicket, onDisk, restoreThroughApi, sendRestore, settle, takeBackup, tempDir,
  withoutTokenVersion,
} from "./helpers/backup";

beforeEach(clearRestoreState);
afterEach(async () => {
  vi.restoreAllMocks();
  await clearRestoreState();
});

const login = (email: string) => request(app).post("/api/auth/login").send({ email, password: PASSWORD });
const tempCollections = async () =>
  (await db().listCollections().toArray()).map((c) => c.name).filter((n) => n.startsWith("restoretmp_"));
const indexNames = async () =>
  Object.fromEntries(
    await Promise.all(
      ["sites", "users", "visitors", "appointments", "visits"].map(async (n) => [
        n,
        (await db().collection(n).indexes()).map(({ v: _v, background: _b, ...i }) => i).sort((a, b) => a.name!.localeCompare(b.name!)),
      ]),
    ),
  );

/** What a busy day does to the data after the backup. */
const wreck = async () => {
  await db().collection("visits").deleteMany({});
  await db().collection("visitors").updateMany({}, { $set: { firstname: "Changed" } });
  await db().collection("sites").updateMany({}, { $set: { name: "Changed" } });
  await db().collection("users").deleteOne({ email: "host@example.com" });
  await createUser({ role: "host", email: "new@example.com" });
};

describe("a full restore", () => {
  it("brings everything back exactly, with its indexes, and people can sign in and work", async () => {
    const { admin, expected, receptionist } = await fillDatabase();
    const before = await dump();
    const indexes = await indexNames();
    const file = await takeBackup();
    await wreck();

    expect(await restoreThroughApi(admin.auth, file)).toMatchObject({ ok: true });
    expect(withoutTokenVersion(await dump())).toEqual(withoutTokenVersion(before));
    expect(await indexNames()).toEqual(indexes);
    expect(await tempCollections()).toEqual([]);

    // Sessions from before have ended; the same password still works, and so does the app.
    expect((await request(app).get("/api/visits/on-site").set(receptionist.auth)).status).toBe(401);
    const desk = await login("desk@example.com");
    expect(desk.status).toBe(200);
    const auth = { Authorization: `Bearer ${desk.body.data.accessToken}` };
    expect((await request(app).get("/api/visits/on-site").set(auth)).body.data).toHaveLength(1);
    expect((await request(app).post(`/api/visits/${expected._id}/check-in`).set(auth)).status).toBe(200);
  });

  it("leaves the admin's login alone and the admin signed in", async () => {
    const { admin } = await fillDatabase();
    const file = await takeBackup();
    // Since the backup: a new email, name and password.
    const user = (await User.findById(admin.user._id).select("+password"))!;
    Object.assign(user, { email: "renamed@example.com", name: "New Name", password: "Changed-123" });
    await user.save();
    await db().collection("users").updateOne({ _id: user._id }, { $set: { password: admin.user.password } }); // helpers sign in with PASSWORD
    const session = await login("renamed@example.com");
    const auth = { Authorization: `Bearer ${session.body.data.accessToken}` };
    const before = (await dump()).users.find((u) => u.email === "renamed@example.com");

    expect(await restoreThroughApi(auth, file)).toMatchObject({ ok: true });
    expect((await dump()).users.find((u) => u._id.$oid === String(user._id))).toEqual(before);
    expect((await request(app).get("/api/users").set(auth)).status).toBe(200);
    const refreshed = await request(app).post("/api/auth/refresh").set("Cookie", refreshCookie(session)!);
    expect(refreshed.status).toBe(200);
    expect((await login("renamed@example.com")).status).toBe(200);
  });

  it("keeps admins the backup does not know, and returns former admins without a password", async () => {
    const { admin } = await fillDatabase();
    const former = await createUser({ role: "admin", email: "former@example.com" });
    const file = await takeBackup(true); // even from a file that holds admin passwords
    await db().collection("users").deleteOne({ _id: former._id });
    const added = await createUser({ role: "admin", email: "added@example.com" });

    expect(await restoreThroughApi(admin.auth, file)).toMatchObject({ ok: true });
    expect((await login("added@example.com")).status).toBe(200);
    expect(await User.exists({ _id: added._id })).toBeTruthy();
    expect((await login("former@example.com")).status).toBe(401);
    expect((await User.findById(former._id).select("+password"))!).toMatchObject({ role: "admin", password: undefined });
  });

  it("works on a fresh installation: the new admin takes over the same email's records", async () => {
    const { admin } = await fillDatabase();
    const file = await takeBackup();
    const before = await dump();
    for (const name of Object.keys(before)) await db().collection(name).deleteMany({});
    const fresh = await loginAs("admin", { email: "boss@example.com" }); // another id, and another site

    expect(await restoreThroughApi(fresh.auth, file)).toMatchObject({ ok: true });
    const after = await dump();
    expect(after.users).toHaveLength(before.users.length);
    expect(after.sites).toEqual(before.sites);
    expect(after.users.find((u) => u.email === "boss@example.com")).toMatchObject({
      _id: { $oid: String(fresh.user._id) }, siteId: before.sites[0]._id,
    });
    const text = JSON.stringify(after.visits);
    expect(text).toContain(String(fresh.user._id));
    expect(text).not.toContain(String(admin.user._id));
  });

  it("clears open invite links and tells clients that the data is new", async () => {
    const { admin, host } = await fillDatabase();
    await issueToken(host.user._id as never, "reset");
    const file = await takeBackup();
    const version = (await request(app).get("/api/backup/status").set(admin.auth)).headers["x-data-version"];
    await restoreThroughApi(admin.auth, file);
    expect(await UserToken.countDocuments()).toBe(0);
    const after = (await request(app).get("/api/backup/status").set(admin.auth)).headers["x-data-version"];
    expect(after).not.toBe(version);
    await restoreState();
    expect((await request(app).get("/api/health")).headers["x-data-version"]).toBe(after);
  });
});

describe("when something goes wrong", () => {
  it("checks the file again during the restore, and a bad one changes nothing", async () => {
    const { admin } = await fillDatabase();
    const before = await dump();
    // Valid until its very last record.
    const file = edited(await takeBackup(), (r) => [...r, r[r.length - 1]]);
    const result = await restoreThroughApi(admin.auth, file);
    expect(result).toMatchObject({ ok: false, message: expect.stringMatching(/in the file twice.*Nothing was changed/) });
    expect(await dump()).toEqual(before);
    expect(await tempCollections()).toEqual([]);
    expect((await restoreState()).phase).toBeNull();
  });

  it("a database failure while loading changes nothing", async () => {
    const { admin } = await fillDatabase();
    const before = await dump();
    const file = await takeBackup();
    const proto = mongoose.mongo.Collection.prototype;
    const insertMany = proto.insertMany;
    vi.spyOn(proto, "insertMany").mockImplementation(function (this: { collectionName: string }, ...args: unknown[]) {
      if (this.collectionName.endsWith("_visits")) return Promise.reject(new Error("out of space"));
      return insertMany.apply(this as never, args as never);
    } as never);
    const result = await restoreThroughApi(admin.auth, file);
    expect(result).toEqual(expect.objectContaining({ ok: false, message: "The restore failed. Nothing was changed." }));
    expect(await dump()).toEqual(before);
    expect(await tempCollections()).toEqual([]);
    expect((await request(app).get("/api/visits").set(admin.auth)).status).toBe(200);
  });

  /** Stops in the middle of the swap, after two collections, as a killed server would. */
  const stopDuringSwap = async (file: Buffer) => {
    const proto = mongoose.mongo.Collection.prototype;
    const rename = proto.rename;
    let renames = 0;
    vi.spyOn(proto, "rename").mockImplementation(function (this: unknown, ...args: unknown[]) {
      if (++renames > 2) return Promise.reject(new Error("killed"));
      return rename.apply(this as never, args as never);
    } as never);
    const { finished } = await startRestore(db(), "stopped", onDisk(file));
    expect((await finished).ok).toBe(false);
    vi.restoreAllMocks();
    expect(await tempCollections()).toHaveLength(3);
    expect((await restoreState()).phase).toBe("ready");
  };

  it("a server that stops in the middle of the swap finishes it when it starts, before answering", { timeout: 120_000 }, async () => {
    const { admin } = await fillDatabase();
    const before = await dump();
    const file = await takeBackup();
    await wreck();
    await stopDuringSwap(file);

    // Until then nobody sees half of the data, and nothing can be changed.
    expect((await request(app).get("/api/visits").set(admin.auth)).body.message).toBe(RESTORING_MESSAGE);

    // The real server, started as in production, on this test database.
    const port = 5600 + Math.floor(Math.random() * 300);
    const server = spawn(process.execPath, ["-r", "ts-node/register/transpile-only", "src/server.ts"], {
      env: { ...process.env, MONGODB_URI: testUri(), PORT: String(port), EMAIL_PROVIDER: "console", RENDER: "" },
      stdio: "ignore",
    });
    try {
      await vi.waitFor(async () => expect((await fetch(`http://127.0.0.1:${port}/api/health`)).status).toBe(200), {
        timeout: 90_000, interval: 250,
      });
      expect(withoutTokenVersion(await dump())).toEqual(withoutTokenVersion(before));
      expect(await tempCollections()).toEqual([]);
      expect(await restoreState()).toMatchObject({ phase: null, last: { id: "stopped", ok: true } });
    } finally {
      server.kill();
    }
  });

  it("removes what a server left when it stopped while loading, but not a restore that is running", async () => {
    await fillDatabase();
    const before = await dump();
    await acquireLock(db(), "gone");
    await db().collection(tempName("gone", "visits")).insertOne({ half: true });
    await db().collection(tempName("older", "visits")).insertOne({ orphan: true });

    await recover(db(), { startup: true });
    expect(await tempCollections()).toEqual([tempName("gone", "visits")]); // renewed just now: still alive
    expect((await restoreState()).phase).toBe("loading");

    await db().collection("restorestate").updateOne({ _id: "lock" as never }, { $set: { heartbeatAt: new Date(Date.now() - 60_000) } });
    await recover(db(), { startup: false });
    expect(await tempCollections()).toEqual([]);
    expect(await restoreState()).toMatchObject({ phase: null, last: { id: "gone", ok: false } });
    expect(await dump()).toEqual(before);
  });
});

describe("while a restore runs", () => {
  it("refuses every change, and a second restore, but lets people read and stay signed in", async () => {
    const { admin, visitor } = await fillDatabase();
    const file = await takeBackup();
    const ticket = await getTicket(admin.auth);
    const session = await login("desk@example.com");
    await acquireLock(db(), "running");
    const before = await dump();

    const auth = admin.auth;
    const changes = [
      request(app).post("/api/auth/login").send({ email: "desk@example.com", password: PASSWORD }),
      request(app).post("/api/auth/forgot-password").send({ email: "desk@example.com" }),
      request(app).post("/api/visitors").set(auth).send({ firstname: "A", lastname: "B" }),
      request(app).put(`/api/visitors/${visitor._id}`).set(auth).send({ firstname: "A" }),
      request(app).delete(`/api/visitors/${visitor._id}`).set(auth),
      request(app).patch("/api/users/me").set(auth).send({ name: "Someone" }),
      sendRestore(auth, file, ticket),
    ];
    for (const res of await Promise.all(changes)) {
      expect(res.status).toBe(503);
      expect(res.body.message).toBe(RESTORING_MESSAGE);
    }
    await expect(acquireLock(db(), "second")).rejects.toThrow(RESTORING_MESSAGE);
    expect((await request(app).get("/api/visitors").set(auth)).status).toBe(200);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", refreshCookie(session)!)).status).toBe(200);
    expect((await request(app).get("/api/backup/status").set(auth)).body.data).toMatchObject({ running: true });
    expect(await dump()).toEqual(before);
  });

  it("waits for a change that had already started", async () => {
    const { admin } = await fillDatabase();
    const file = onDisk(await takeBackup());
    const { beginWrite } = await import("../src/services/backup/state");
    const end = await beginWrite();
    const { finished } = await startRestore(db(), "waits", file);
    let done = false;
    void finished.then(() => (done = true));
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(done).toBe(false);
    expect(await tempCollections()).toEqual([]);
    end();
    expect((await finished).ok).toBe(true);
    expect((await request(app).get("/api/users").set(admin.auth)).status).toBe(200);
  });

  it("one password check allows one restore", async () => {
    const { admin } = await fillDatabase();
    const file = await takeBackup();
    const ticket = await getTicket(admin.auth);
    expect((await sendRestore(admin.auth, file, ticket)).status).toBe(202);
    await vi.waitFor(async () => expect((await restoreState()).phase).toBeNull(), { timeout: 20_000 });
    expect((await sendRestore(admin.auth, file, ticket)).status).toBe(403);
  });
});

const testUri = (name = mongoose.connection.name) => {
  const { hosts, replicaSet } = mongoose.connection.getClient().options;
  return `mongodb://${hosts[0].host}:${hosts[0].port}/${name}?replicaSet=${replicaSet}`;
};

describe("the server commands", () => {
  const script = (name: string, ...args: string[]) =>
    promisify(execFile)(process.execPath, ["-r", "ts-node/register/transpile-only", `src/scripts/${name}.ts`, ...args], {
      env: { ...process.env, MONGODB_URI: testUri(), EMAIL_PROVIDER: "console", RENDER: "" },
    });

  it("back up everything with the admin login, and restore only into an empty database", { timeout: 180_000 }, async () => {
    await fillDatabase();
    await settle();
    const before = await dump();
    const folder = path.join(tempDir, "backups");
    mkdirSync(folder);
    const { stdout } = await script("backup", folder);
    expect(stdout).toContain("this file can be restored");
    expect(stdout).not.toContain("example.com");
    const [name, ...others] = readdirSync(folder);
    expect(others).toEqual([]); // no .partial left
    expect(name).toMatch(/^visitor-management-pro-\d{4}-\d\d-\d\d-\d{4}\.jsonl\.gz$/);

    const file = path.join(folder, name);
    await expect(script("restore", file, mongoose.connection.name)).rejects.toMatchObject({ stderr: expect.stringContaining("is not empty") });
    expect(await dump()).toEqual(before);

    const target = mongoose.connection.getClient().db("brought-back");
    try {
      await script("restore", file, "brought-back");
      const after = await dump(target);
      expect(withoutTokenVersion(after)).toEqual(withoutTokenVersion(before));
      expect(after.users.find((u) => u.email === "boss@example.com")!.password).toMatch(/^\$2/);
    } finally {
      await target.dropDatabase();
    }
  });
});
