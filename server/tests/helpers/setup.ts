// Runs before each test file, before the app (and config/env.ts) is imported.
import { afterAll, afterEach, beforeAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-access-secret-0123456789abcdef0123456789";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-0123456789abcdef012345678";
process.env.BCRYPT_SALT_ROUNDS = "4";
process.env.CLIENT_URLS = "http://localhost:8080";
process.env.MONGODB_URI = "mongodb://127.0.0.1:1/unused"; // never use a real database in tests

let mongo: MongoMemoryServer;

beforeAll(async () => {
  // A cold start on a busy machine can take longer than the 10 s default.
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60_000 } });
  await mongoose.connect(mongo.getUri());
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
