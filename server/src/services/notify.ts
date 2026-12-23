// services/notify.ts
import { logger } from "../utils/logger";

/**
 * Runs an email task in the background and only logs a failure, so a slow or broken email
 * provider never delays or fails a request. Call it after the data is saved. Returns the
 * promise so tests can await it.
 */
export const notify = (label: string, task: () => Promise<void>): Promise<void> =>
  task().catch((err: unknown) => {
    // Ids and labels only: no names or addresses in logs.
    logger.error("Notification failed", { label, error: (err as Error)?.message });
  });
