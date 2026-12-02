// middleware/auth.middleware.ts
import { Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AppError, asyncHandler } from "./error.middleware";
import User from "../models/User.model";
import { accountDisabled, verifyAccessToken, type TokenPayload } from "../services/auth.service";
import type { AuthRequest } from "../types/auth.types";
import type { UserRole } from "../types/user.types";

const bearerToken = (req: AuthRequest): string | undefined => {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice(7) : undefined;
};

// Protect routes: valid JWT, user exists, token not revoked, user active.
export const protect = asyncHandler(async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const token = bearerToken(req);
  if (!token) return next(new AppError("Access denied. No token provided", 401));

  let payload: TokenPayload;
  try {
    payload = verifyAccessToken(token);
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) return next(new AppError("Access token has expired", 401));
    return next(new AppError("Invalid access token", 401));
  }

  const user = await User.findById(payload.id);
  if (!user) return next(new AppError("The user belonging to this token no longer exists", 401));
  if ((payload.tv ?? -1) !== user.tokenVersion) return next(new AppError("Your session has ended. Please sign in again", 401));
  if (!user.isActive) return next(accountDisabled());

  req.user = {
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    siteId: user.siteId ? String(user.siteId) : null,
  };
  next();
});

// Restrict to specific roles
export const restrictTo =
  (...roles: UserRole[]) =>
  (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError("You do not have permission to perform this action", 403));
    }
    next();
  };
