// server.ts
import { env } from "./config/env";
import app from "./app";
import { connectDB } from "./config/database";
import { logger } from "./utils/logger";

async function startServer() {
  try {
    await connectDB(env.MONGODB_URI);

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
