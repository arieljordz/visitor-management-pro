// controllers/auth.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import * as authService from "../services/auth.service";
import { getUser } from "../services/user.service";
import type { AuthRequest } from "../types/auth.types";
import type { IUserDocument } from "../models/User.model";

/** Sets the refresh cookie and returns the access token plus the user. */
const startSession = (res: Response, user: IUserDocument, message?: string) => {
  res.cookie(authService.REFRESH_COOKIE, authService.signRefreshToken(user), authService.refreshCookieOptions());
  sendSuccess(res, { accessToken: authService.signAccessToken(user), user: user.toJSON() }, { message });
};

export const login = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await authService.authenticate(req.body.email, req.body.password);
  startSession(res, user, "Login successful");
});

export const getMe = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await getUser(req.user!.id);
  sendSuccess(res, { user: user.toJSON() });
});

export const refreshToken = asyncHandler(async (req: AuthRequest, res: Response) => {
  try {
    const user = await authService.userFromRefreshToken(req.cookies?.[authService.REFRESH_COOKIE]);
    sendSuccess(res, { accessToken: authService.signAccessToken(user), user: user.toJSON() });
  } catch (err) {
    authService.clearRefreshCookies(res);
    throw err;
  }
});

export const logout = asyncHandler(async (_req: AuthRequest, res: Response) => {
  authService.clearRefreshCookies(res);
  sendSuccess(res, null, { message: "Logged out successfully" });
});

// Always 200 with the same message, whether or not the email exists.
export const forgotPassword = asyncHandler(async (req: AuthRequest, res: Response) => {
  await authService.requestPasswordReset(req.body.email);
  sendSuccess(res, null, { message: "If an account exists for that email, a reset link is on its way." });
});

export const resetPassword = asyncHandler(async (req: AuthRequest, res: Response) => {
  await authService.resetPassword(req.body.token, req.body.password);
  authService.clearRefreshCookies(res);
  sendSuccess(res, null, { message: "Your password has been reset. You can sign in now." });
});

export const getInvite = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await authService.getInvite(req.params.token));
});

// Accepting signs the user in straight away.
export const acceptInvite = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await authService.acceptInvite(req.body.token, req.body.password, req.body.name);
  startSession(res, user, "Welcome! Your password is set.");
});
