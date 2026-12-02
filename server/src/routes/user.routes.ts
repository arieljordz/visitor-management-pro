// routes/user.routes.ts
import express from "express";
import {
  changeMyPassword,
  getMe,
  getUser,
  getUserStats,
  inviteUser,
  listUsers,
  resendInvite,
  setUserStatus,
  updateMe,
  updateUser,
} from "../controllers/user.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  changePasswordSchema,
  inviteUserSchema,
  listUsersSchema,
  setStatusSchema,
  updateMeSchema,
  updateUserSchema,
  userIdSchema,
} from "../schemas/user.schemas";

const router = express.Router();

router.use(protect);

// Current user (all roles)
router.get("/me", restrictTo("admin", "receptionist", "host"), getMe);
router.patch("/me", restrictTo("admin", "receptionist", "host"), validate(updateMeSchema), updateMe);
router.patch(
  "/me/password",
  restrictTo("admin", "receptionist", "host"),
  validate(changePasswordSchema),
  changeMyPassword,
);

// Receptionists may call GET /users?role=host (host picker); the service enforces it.
router.get("/", restrictTo("admin", "receptionist"), validate(listUsersSchema), listUsers);

// Admin only
router.get("/stats", restrictTo("admin"), getUserStats);
router.post("/invite", restrictTo("admin"), validate(inviteUserSchema), inviteUser);
router.get("/:id", restrictTo("admin"), validate(userIdSchema), getUser);
router.patch("/:id", restrictTo("admin"), validate(updateUserSchema), updateUser);
router.patch("/:id/status", restrictTo("admin"), validate(setStatusSchema), setUserStatus);
router.post("/:id/resend-invite", restrictTo("admin"), validate(userIdSchema), resendInvite);

export default router;
