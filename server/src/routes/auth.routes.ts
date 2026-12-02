// routes/auth.routes.ts
import express from "express";
import { protect } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import { authLimiter, sensitiveAuthLimiter } from "../middleware/rateLimit.middleware";
import {
  acceptInviteSchema,
  forgotPasswordSchema,
  inviteTokenSchema,
  loginSchema,
  resetPasswordSchema,
} from "../schemas/auth.schemas";
import {
  acceptInvite,
  forgotPassword,
  getInvite,
  getMe,
  login,
  logout,
  refreshToken,
  resetPassword,
} from "../controllers/auth.controller";

const router = express.Router();

router.use(authLimiter);

// There is no public registration: accounts are created by admin invite only.
router.post("/login", sensitiveAuthLimiter, validate(loginSchema), login);
router.post("/refresh", refreshToken);
router.post("/logout", logout);
router.get("/me", protect, getMe);

router.post("/forgot-password", sensitiveAuthLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post("/reset-password", sensitiveAuthLimiter, validate(resetPasswordSchema), resetPassword);

router.get("/invite/:token", validate(inviteTokenSchema), getInvite);
router.post("/accept-invite", sensitiveAuthLimiter, validate(acceptInviteSchema), acceptInvite);

export default router;
