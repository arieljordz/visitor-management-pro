// server.ts
import { env } from "./config/env";
import app from "./app";
import { connectDB } from "./config/database";
import { logger } from "./utils/logger";
import User from "./models/User.model";
import Visit from "./models/Visit.model";
import { startJobs } from "./jobs/nightly";
import { recoverAtStartup, watchRestores } from "./services/backup";

/** Data from before Phase 3 needs `npm run migrate:sites`; say so at startup instead of failing later. */
async function warnIfSitesNotMigrated() {
  const unlinked = await User.countDocuments({ $or: [{ siteId: { $exists: false } }, { siteId: null }] });
  if (unlinked > 0) {
    logger.warn(`${unlinked} users have no site. Run "npm run migrate:sites" (see docs/ROADMAP.md, Phase 3).`);
  }
}

/** Mongoose builds indexes in the background and hides failures; the one-open-visit rule depends on one. */
async function warnIfVisitIndexesFailed() {
  try {
    await Visit.init();
  } catch (err) {
    logger.error("Visit indexes could not be built; double check-ins are not blocked", {
      message: (err as { codeName?: string }).codeName ?? "unknown", // the full message can contain ids
    });
  }
}

async function startServer() {
  try {
    await connectDB(env.MONGODB_URI);
    await recoverAtStartup(); // before any request: finish or remove an interrupted restore
    watchRestores();
    await warnIfSitesNotMigrated();
    await warnIfVisitIndexesFailed();
    startJobs();

    const server = app.listen(env.PORT, () => {
      logger.info(`Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    });

    // A slow connection gets 15 minutes to upload a backup (the default is 5).
    server.requestTimeout = 15 * 60 * 1000;

    process.on("unhandledRejection", (err: Error) => {
      logger.error("Unhandled promise rejection", { message: err?.message });
      server.close(() => process.exit(1));
    });

    process.on("uncaughtException", (err: Error) => {
      logger.error("Uncaught exception", { message: err.message });
      process.exit(1);
    });
  } catch (error) {
    logger.error("Failed to start server", { message: (error as Error).message });
    process.exit(1);
  }
}

startServer();
