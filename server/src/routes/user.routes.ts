// routes/user.routes.ts
import express from "express";
import {
  getAllUsers,
  getUserById,
  getProfile,
  updateProfile,
  changePassword,
  updateUser,
  deleteAccount,
  deleteUser,
  getUserStats,
  toggleUserStatus,
  createUser,
} from "../controllers/user.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  changePasswordSchema,
  createUserSchema,
  deleteAccountSchema,
  listUsersSchema,
  toggleStatusSchema,
  updateProfileSchema,
  updateUserSchema,
  userIdSchema,
} from "../schemas/user.schemas";

const router = express.Router();

router.use(protect);

// Current user routes
router.get("/profile", getProfile);
router.patch("/profile", validate(updateProfileSchema), updateProfile);
router.patch("/change-password", validate(changePasswordSchema), changePassword);
router.delete("/account", validate(deleteAccountSchema), deleteAccount);

// Admin only routes
router.use(restrictTo("admin"));

router.post("/", validate(createUserSchema), createUser);
router.get("/", validate(listUsersSchema), getAllUsers);
router.get("/stats", getUserStats);
router.get("/:id", validate(userIdSchema), getUserById);
router.put("/:id", validate(updateUserSchema), updateUser);
router.delete("/:id", validate(userIdSchema), deleteUser);
router.patch("/:id/toggle-status", validate(toggleStatusSchema), toggleUserStatus);

export default router;
