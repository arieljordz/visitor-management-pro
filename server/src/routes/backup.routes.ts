// routes/backup.routes.ts
import express from "express";
import { check, confirmRestore, download, restore, status } from "../controllers/backup.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { sensitiveAuthLimiter } from "../middleware/rateLimit.middleware";
import { validate } from "../middleware/validate.middleware";
import { confirmRestoreSchema, downloadBackupSchema } from "../schemas/backup.schemas";

const router = express.Router();

router.use(protect, restrictTo("admin"));

router.get("/status", status);
// The password checks count towards the same limit as signing in.
router.post("/download", sensitiveAuthLimiter, validate(downloadBackupSchema), download);
router.post("/check", check);
router.post("/confirm", sensitiveAuthLimiter, validate(confirmRestoreSchema), confirmRestore);
router.post("/restore", restore);

export default router;
