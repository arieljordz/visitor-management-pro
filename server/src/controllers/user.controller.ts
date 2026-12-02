// controllers/user.controller.ts
// Phase 2 replaces create with invites and moves this logic into a user service.
import { Response, NextFunction } from "express";
import { AppError, asyncHandler } from "../middleware/error.middleware";
import User from "../models/User.model";
import { buildPageMeta, escapeRegex, sendSuccess } from "../utils/helpers";
import type { AuthRequest } from "../types/auth.types";
import type { ListQuery } from "../utils/validators";

const emailInUse = () => new AppError("Email already in use", 409, [{ field: "email", message: "Already in use" }]);

// Get all users (Admin only)
export const getAllUsers = asyncHandler(async (req: AuthRequest, res: Response) => {
  const q = req.query as unknown as ListQuery;
  const term = q.search ?? q.q;
  const rx = term ? { $regex: escapeRegex(term), $options: "i" } : undefined;
  const filter = rx ? { $or: [{ name: rx }, { email: rx }] } : {};

  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .sort({ [q.sortColumn]: q.sortOrder === "asc" ? 1 : -1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit),
  ]);

  sendSuccess(res, users.map((u) => u.toJSON()), { meta: buildPageMeta(q.page, q.limit, total) });
});

// Get user by ID
export const getUserById = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const user = await User.findById(req.params.id);
  if (!user) return next(new AppError("User not found", 404));
  sendSuccess(res, user);
});

// Get current user profile
export const getProfile = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const user = await User.findById(req.user!.id);
  if (!user) return next(new AppError("User not found", 404));
  sendSuccess(res, user);
});

// Update current user profile (body already whitelisted by updateProfileSchema)
export const updateProfile = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const userId = req.user!.id;
  const { email } = req.body;

  if (email && (await User.exists({ email, _id: { $ne: userId } }))) return next(emailInUse());

  const user = await User.findByIdAndUpdate(userId, { $set: req.body }, { new: true, runValidators: true });
  if (!user) return next(new AppError("User not found", 404));
  sendSuccess(res, user, { message: "Profile updated successfully" });
});

// Change password
export const changePassword = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user!.id).select("+password");
  if (!user) return next(new AppError("User not found", 404));

  if (!(await user.comparePassword(currentPassword))) {
    return next(
      new AppError("Current password is incorrect", 400, [{ field: "currentPassword", message: "Incorrect password" }]),
    );
  }

  user.password = newPassword;
  await user.save();

  sendSuccess(res, null, { message: "Password changed successfully" });
});

// Create user (Admin only)
export const createUser = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { name, email, role, avatar } = req.body;

  if (await User.exists({ email })) return next(emailInUse());

  // The temporary default password is removed in Phase 2 (invite flow).
  const user = await User.create({ name, email, password: "P@ssw0rd", role, avatar });

  sendSuccess(res, user, { status: 201, message: "User created successfully" });
});

// Update user by ID (Admin only; body whitelisted by updateUserSchema, so no password)
export const updateUser = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { id } = req.params;

  if (req.body.email && (await User.exists({ email: req.body.email, _id: { $ne: id } }))) {
    return next(emailInUse());
  }

  const user = await User.findByIdAndUpdate(id, { $set: req.body }, { new: true, runValidators: true });
  if (!user) return next(new AppError("User not found", 404));
  sendSuccess(res, user, { message: "User updated successfully" });
});

// Delete current user account
export const deleteAccount = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const user = await User.findById(req.user!.id).select("+password");
  if (!user) return next(new AppError("User not found", 404));

  if (!(await user.comparePassword(req.body.password))) {
    return next(new AppError("Incorrect password", 400, [{ field: "password", message: "Incorrect password" }]));
  }

  await user.deleteOne();
  sendSuccess(res, null, { message: "Account deleted successfully" });
});

// Delete user by ID (Admin only)
export const deleteUser = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) return next(new AppError("User not found", 404));
  sendSuccess(res, null, { message: "User deleted successfully" });
});

// Get user statistics (Admin only)
export const getUserStats = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const [overview] = await User.aggregate([
    {
      $group: {
        _id: null,
        totalUsers: { $sum: 1 },
        totalAdmins: { $sum: { $cond: [{ $eq: ["$role", "admin"] }, 1, 0] } },
        totalRegularUsers: { $sum: { $cond: [{ $eq: ["$role", "user"] }, 1, 0] } },
        verifiedUsers: { $sum: { $cond: [{ $eq: ["$isEmailVerified", true] }, 1, 0] } },
        unverifiedUsers: { $sum: { $cond: [{ $eq: ["$isEmailVerified", false] }, 1, 0] } },
      },
    },
    { $project: { _id: 0 } },
  ]);

  sendSuccess(res, {
    overview: overview ?? { totalUsers: 0, totalAdmins: 0, totalRegularUsers: 0, verifiedUsers: 0, unverifiedUsers: 0 },
  });
});

// Toggle user status (Admin only)
// The User model gets `isActive` in Phase 2; until then the flag is accepted but not stored.
export const toggleUserStatus = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { isActive } = req.body;
  const user = await User.findByIdAndUpdate(req.params.id, { $set: { isActive } }, { new: true, runValidators: true });
  if (!user) return next(new AppError("User not found", 404));
  sendSuccess(res, user, { message: `User ${isActive ? "activated" : "deactivated"} successfully` });
});
