// scripts/migrate-sites.ts
// One-time upgrade of existing data to the Phase 3 model (safe to re-run):
//   npm run migrate:sites                                   # local MongoDB
//   npm run migrate:sites -- --yes --timezone=Asia/Manila   # any other host, e.g. production
// Creates the default site if there is none, links every user, visitor and
// appointment to it, renames appointment visitDate → scheduledAt and rebuilds indexes.
import mongoose from "mongoose";
import { env } from "../config/env";
import { migrateToSites } from "../migrations/sites";
import { assertNoRestore } from "../services/backup/state";
import { isValidTimeZone } from "../utils/timezone";

const isLocalUri = (uri: string) => /^mongodb(\+srv)?:\/\/([^@/]*@)?(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(uri);
const hostOf = (uri: string) => uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];
const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");

async function main() {
  if (!isLocalUri(env.MONGODB_URI) && !process.argv.includes("--yes")) {
    console.error(
      `MONGODB_URI points at ${hostOf(env.MONGODB_URI)}, which is not local.\n` +
        "Back up the database first, then re-run with `npm run migrate:sites -- --yes`.",
    );
    process.exit(1);
  }
  const timezone = arg("timezone");
  if (timezone && !isValidTimeZone(timezone)) {
    console.error(`Unknown time zone "${timezone}". Use an IANA name such as Asia/Manila.`);
    process.exit(1);
  }

  await mongoose.connect(env.MONGODB_URI);
  await assertNoRestore(mongoose.connection.db);
  console.log(`Migrating ${hostOf(env.MONGODB_URI)} ...`);
  const result = await migrateToSites({ timezone, siteName: arg("name") });
  console.log(
    `${result.siteCreated ? "Created" : "Using"} site ${result.siteId}.\n` +
      `Linked ${result.users} users, ${result.visitors} visitors and ${result.appointments} appointments.\n` +
      `Dropped old indexes: ${result.droppedIndexes.join(", ") || "none"}.`,
  );
  if (!result.siteCreated) console.log("(--timezone and --name only apply when the site is created.)");
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Migration failed:", (err as Error).message);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
