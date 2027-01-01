// middleware/restore.middleware.ts
// Runs before every API route. While a backup is being restored it refuses changes, and it tells
// clients which version of the data they are looking at, so open devices reload after a restore.
import { Request, Response, NextFunction } from "express";
import { asyncHandler } from "./error.middleware";
import { beginWrite, restoreState, restoring } from "../services/backup/state";

export const DATA_VERSION_HEADER = "X-Data-Version";

/** POSTs that change nothing. Refusing a token refresh would sign people out. */
const READ_ONLY_POSTS = new Set(["/auth/refresh", "/auth/logout", "/visits/lookup"]);

export const restoreGate = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const path = req.path.replace(/\/$/, "");
  const reads = ["GET", "HEAD", "OPTIONS"].includes(req.method) || READ_ONLY_POSTS.has(path);
  // A change always asks the database; reading may use an answer up to a second old.
  const { phase, version } = await restoreState(reads ? 1000 : 0);
  res.setHeader(DATA_VERSION_HEADER, version);

  if (reads) {
    // For the moment of the swap, a page could mix old and new data. The web app waits and asks again.
    if (phase === "ready" && path !== "/backup/status" && path !== "/auth/refresh") throw restoring();
    return next();
  }
  const end = await beginWrite();
  // The backup endpoints change no data themselves; a restore must not wait for its own request.
  if (path.startsWith("/backup/")) end();
  else res.once("close", end);
  next();
});
