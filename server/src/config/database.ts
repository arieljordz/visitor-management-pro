// config/database.ts
import mongoose from "mongoose";
import { logger } from "../utils/logger";

const connectDB = async (mongoURI: string): Promise<void> => {
  try {
    const conn = await mongoose.connect(mongoURI);
    logger.info(`MongoDB connected: ${conn.connection.host}`);
  } catch (error) {
    logger.error("MongoDB connection error", { message: (error as Error).message });
    process.exit(1);
  }
};

mongoose.connection.on("error", (error) => {
  logger.error("Mongoose connection error", { message: error.message });
});

mongoose.connection.on("disconnected", () => {
  logger.warn("Mongoose disconnected from MongoDB");
});

// Graceful shutdown
const gracefulShutdown = async (signal: string) => {
  logger.info(`${signal} received. Closing MongoDB connection...`);
  try {
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    logger.error("Error during MongoDB shutdown", { message: (error as Error).message });
    process.exit(1);
  }
};

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

export { connectDB };
