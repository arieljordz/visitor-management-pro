// controllers/auth.controller.ts
import { Response, NextFunction } from "express";
import User from "../models/User.model";
import { AppError, asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import {
  REFRESH_COOKIE,
  authenticate,
  clearRefreshCookieOptions,
  refreshCookieOptions,
  signAccessToken,
  signRefreshToken,
  userFromRefreshToken,
} from "../services/auth.service";
import type { AuthRequest } from "../types/auth.types";

// -----------------------------
// Register user (public register is removed in Phase 2)
// -----------------------------
export const register = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const { name, email, password } = req.body;

  if (await User.exists({ email })) {
    return next(new AppError("Email already in use", 409, [{ field: "email", message: "Already in use" }]));
  }

  const user = await User.create({ name, email, password });

  sendSuccess(res, { user: user.toJSON() }, {
    status: 201,
    message: "User registered successfully. Please verify your email before logging in.",
  });
});

// -----------------------------
// Login user
// -----------------------------
export const login = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await authenticate(req.body.email, req.body.password);

  res.cookie(REFRESH_COOKIE, signRefreshToken(user.id), refreshCookieOptions());

  sendSuccess(res, { accessToken: signAccessToken(user.id), user: user.toJSON() }, { message: "Login successful" });
});

// -----------------------------
// Get current user profile
// -----------------------------
export const getMe = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  const user = await User.findById(req.user!.id);
  if (!user) return next(new AppError("User not found", 404));
  sendSuccess(res, { user: user.toJSON() });
});

// -----------------------------
// Refresh access token (reads the httpOnly cookie)
// -----------------------------
export const refreshToken = asyncHandler(async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = await userFromRefreshToken(req.cookies?.[REFRESH_COOKIE]);
    sendSuccess(res, { accessToken: signAccessToken(user.id), user: user.toJSON() });
  } catch (err) {
    res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions());
    next(err);
  }
});

// -----------------------------
// Logout user
// -----------------------------
export const logout = asyncHandler(async (_req: AuthRequest, res: Response) => {
  res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions());
  sendSuccess(res, null, { message: "Logged out successfully" });
});
