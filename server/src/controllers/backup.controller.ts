// controllers/backup.controller.ts
import { pipeline } from "stream/promises";
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import * as backup from "../services/backup";
import { backupFileName } from "../services/backup/format";
import { logger } from "../utils/logger";
import { sendSuccess } from "../utils/helpers";
import type { AuthRequest } from "../types/auth.types";

const declaredBytes = (req: AuthRequest) => Number(req.headers["content-length"] ?? 0);

export const status = asyncHandler(async (_req: AuthRequest, res: Response) => {
  res.setHeader("Cache-Control", "no-store");
  sendSuccess(res, await backup.backupStatus());
});

/** A file, not the JSON envelope. The web app names it by the device's own time. */
export const download = asyncHandler(async (req: AuthRequest, res: Response) => {
  await backup.confirmPassword(req.user!.id, req.body.password);
  const { stream } = await backup.downloadBackup();
  res.setHeader("Content-Type", "application/gzip");
  res.setHeader("Content-Disposition", `attachment; filename="${backupFileName()}"`);
  res.setHeader("Cache-Control", "no-store, no-transform");
  try {
    await pipeline(stream, res);
  } catch (err) {
    // pipeline has cut the connection, so the browser reports a failed download, not a short file.
    logger.warn("A backup download did not finish", { code: (err as { code?: unknown }).code });
  }
});

export const check = asyncHandler(async (req: AuthRequest, res: Response) => {
  const upload = await backup.saveUpload(req, declaredBytes(req));
  try {
    sendSuccess(res, await backup.checkBackup(upload.file));
  } finally {
    await upload.remove();
  }
});

export const confirmRestore = asyncHandler(async (req: AuthRequest, res: Response) => {
  await backup.confirmPassword(req.user!.id, req.body.password);
  sendSuccess(res, { ticket: backup.issueTicket(req.user!.id) });
});

/** Answers once the restore has started; the result is in GET /backup/status. */
export const restore = asyncHandler(async (req: AuthRequest, res: Response) => {
  const id = backup.checkTicket(req.get("X-Restore-Ticket"), req.user!.id);
  const upload = await backup.saveUpload(req, declaredBytes(req));
  try {
    await backup.restoreBackup(id, upload);
  } catch (err) {
    await upload.remove();
    throw err;
  }
  sendSuccess(res, { id }, { status: 202, message: "The restore has started" });
});
