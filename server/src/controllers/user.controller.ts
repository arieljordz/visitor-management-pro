// controllers/user.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import * as userService from "../services/user.service";
import { REFRESH_COOKIE, refreshCookieOptions, signAccessToken, signRefreshToken } from "../services/auth.service";
import type { AuthRequest } from "../types/auth.types";

// ---------------- Current user ----------------

export const getMe = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await userService.getUser(req.user!.id));
});

export const updateMe = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await userService.updateMe(req.user!.id, req.body);
  sendSuccess(res, user, { message: "Profile updated successfully" });
});

/**
 * Other sessions are revoked (tokenVersion bump); this one continues with fresh tokens,
 * so the user is not signed out of the tab they changed the password in.
 */
export const changeMyPassword = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  const user = await userService.changeMyPassword(req.user!.id, currentPassword, newPassword);
  res.cookie(REFRESH_COOKIE, signRefreshToken(user), refreshCookieOptions());
  sendSuccess(
    res,
    { accessToken: signAccessToken(user) },
    { message: "Password changed. Other devices have been signed out." },
  );
});

// ---------------- Admin (list also: receptionist with ?role=host) ----------------

export const listUsers = asyncHandler(async (req: AuthRequest, res: Response) => {
  const query = req.query as unknown as userService.UserListQuery;
  const { items, meta } = await userService.listUsers(query, req.user!);
  sendSuccess(res, items, { meta });
});

export const getUser = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, userService.toAdminDto(await userService.getUser(req.params.id)));
});

export const inviteUser = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await userService.inviteUser(req.body, req.user!);
  sendSuccess(res, userService.toAdminDto(user), { status: 201, message: "Invite sent" });
});

export const resendInvite = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await userService.resendInvite(req.params.id, req.user!);
  sendSuccess(res, userService.toAdminDto(user), { message: "Invite sent again" });
});

export const updateUser = asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await userService.updateUser(req.params.id, req.body, req.user!);
  sendSuccess(res, userService.toAdminDto(user), { message: "User updated successfully" });
});

export const setUserStatus = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { isActive } = req.body;
  const { user, openWork } = await userService.setUserStatus(req.params.id, isActive, req.user!);
  sendSuccess(res, userService.toAdminDto(user), {
    meta: openWork,
    message: `User ${isActive ? "activated" : "deactivated"} successfully`,
  });
});

export const getUserStats = asyncHandler(async (_req: AuthRequest, res: Response) => {
  sendSuccess(res, await userService.userStats());
});
