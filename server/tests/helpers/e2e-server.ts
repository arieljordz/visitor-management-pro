// The server for the browser tests (client/e2e): the built web app and the API in one process,
// on an in-memory MongoDB filled with client/e2e/test-data.json. Started by client/playwright.config.ts.
//
// server/.env may point at a live database. Values set here win over that file (dotenv never
// overrides), so they must be set before anything from src/ is loaded: hence the import()s below.
import { mkdirSync, rmSync } from "fs";
import os from "os";
import path from "path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import data from "../../../client/e2e/test-data.json";

const origin = `http://localhost:${data.port}`;

Object.assign(process.env, {
  NODE_ENV: "test", // no rate limits, no logs, no printed emails
  PORT: String(data.port),
  MONGODB_URI: "mongodb://127.0.0.1:1/unused",
  CLIENT_URLS: origin,
  APP_URL: origin,
  JWT_SECRET: "e2e-access-secret-0123456789abcdef0123456789",
  JWT_REFRESH_SECRET: "e2e-refresh-secret-0123456789abcdef012345678",
  BCRYPT_SALT_ROUNDS: "4",
  EMAIL_PROVIDER: "console",
  RESEND_API_KEY: "",
});

async function main() {
  // One fixed folder, emptied on every start: Playwright kills this process on Windows, so it cannot tidy up.
  const dbPath = path.join(os.tmpdir(), "vmp-e2e-db");
  rmSync(dbPath, { recursive: true, force: true, maxRetries: 5 });
  mkdirSync(dbPath, { recursive: true });

  const mongo = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger", args: ["--wiredTigerCacheSizeGB", "0.25"] },
    instanceOpts: [{ dbPath, launchTimeout: 60_000 }],
  });

  const { default: mongoose } = await import("mongoose");
  await mongoose.connect(mongo.getUri(), { w: 1, journal: false });

  const { createApp } = await import("../../src/app");
  const { WEB_DIR, hasWebBuild } = await import("../../src/middleware/web.middleware");
  if (!hasWebBuild(WEB_DIR)) throw new Error("No web build. Run `npm run test:e2e` in client/, which builds it first.");

  // Collections and indexes first: creating them during a transaction makes it retry.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  await seed();

  createApp(WEB_DIR).listen(data.port, () => console.log(`E2E server on ${origin}`));
}

async function seed() {
  const { default: Site } = await import("../../src/models/Site.model");
  const { default: User } = await import("../../src/models/User.model");
  const { default: Visitor } = await import("../../src/models/Visitor.model");
  const { createVisit } = await import("../../src/services/visit.service");

  const site = await Site.create({ name: "E2E HQ", timezone: "Asia/Manila", badgeLabelSize: "4x3" });
  const siteId = site._id;
  const account = (role: keyof typeof data.users) =>
    User.create({ ...data.users[role], role, siteId, password: data.password, isActive: true, isEmailVerified: true });

  await account("admin");
  await account("receptionist");
  const host = await account("host");
  const visitor = await Visitor.create({ ...data.expectedVisitor, siteId });
  await createVisit({
    visitorId: String(visitor._id),
    hostId: String(host._id),
    siteId: String(siteId),
    purpose: "Quarterly review",
    type: "pre_registered",
    expectedAt: new Date(),
  });
}

main().catch((err) => {
  console.error("E2E server failed to start:", (err as Error).message);
  process.exit(1);
});
