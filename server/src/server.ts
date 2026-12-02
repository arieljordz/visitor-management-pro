// server.ts
import { env } from "./config/env";
import app from "./app";
import { connectDB } from "./config/database";
import { logger } from "./utils/logger";
import User from "./models/User.model";
import { startJobs } from "./jobs/nightly";

/** Data from before Phase 3 needs `npm run migrate:sites`; say so at startup instead of failing later. */
async function warnIfSitesNotMigrated() {
  const unlinked = await User.countDocuments({ $or: [{ siteId: { $exists: false } }, { siteId: null }] });
  if (unlinked > 0) {
    logger.warn(`${unlinked} users have no site. Run "npm run migrate:sites" (see docs/ROADMAP.md, Phase 3).`);
  }
}

async function startServer() {
  try {
    await connectDB(env.MONGODB_URI);
    await warnIfSitesNotMigrated();
    startJobs();

    const server = app.listen(env.PORT, () => {
      logger.info(`Server running in ${env.NODE_ENV} mode on port ${env.PORT}`);
    });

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
