// utils/transaction.ts
import mongoose, { type ClientSession } from "mongoose";

/**
 * Runs `work` in one MongoDB transaction: every write in it is saved, or none is.
 *
 * - Pass `session` to every query inside `work`; a query without it runs outside the transaction.
 * - `work` may run more than once: MongoDB retries it when another request changed the same
 *   record. Keep emails and other side effects out of it, and send them after this resolves.
 * - An AppError thrown inside rolls everything back and reaches the caller unchanged.
 *
 * Needs a replica set (Atlas always is one; a local mongod must be started as one).
 */
export const inTransaction = async <T>(work: (session: ClientSession) => Promise<T>): Promise<T> => {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
};
