// schemas/backup.schemas.ts
// Request rules for /api/backup. Files are sent as the plain request body and checked by
// services/backup/read.ts.
import { z } from "zod";

const password = z.string().min(1, "Password is required").max(128);

export const downloadBackupSchema = { body: z.object({ password }) };

export const confirmRestoreSchema = {
  body: z.object({ password, confirm: z.literal("RESTORE", { message: "Type RESTORE to confirm" }) }),
};
