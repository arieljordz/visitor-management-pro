// Runs before each test file, before the app (and config/env.ts) is imported.
import { afterAll, afterEach, beforeAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-0123456789abcdef0123456789";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-0123456789abcdef012345678";
process.env.BCRYPT_SALT_ROUNDS = "4";
process.env.CLIENT_URLS = "http://localhost:8080";
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused"; // never use a real database in tests

let mongo: MongoMemoryReplSet;

beforeAll(async () => {
  // A cold start on a busy machine can take longer than the 10 s default.
  // A one-member replica set, because transactions need one (as on Atlas).
  mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    instanceOpts: [{ launchTimeout: 60_000 }],
  });
  // w:1 skips the disk flush a replica set waits for on every write; nothing here outlives the run.
  await mongoose.connect(mongo.getUri(), { w: 1, journal: false });
  // Build collections and indexes first: creating them during a transaction makes it retry.
  await import("../../src/app");
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
