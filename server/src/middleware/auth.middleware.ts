// middleware/auth.middleware.ts
import { Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { AppError, asyncHandler } from "./error.middleware";
import User from "../models/User.model";
import { verifyAccessToken } from "../services/auth.service";
import type { AuthRequest } from "../types/auth.types";

const bearerToken = (req: AuthRequest): string | undefined => {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice(7) : undefined;
};

// Protect routes - verify JWT access token
export const protect = asyncHandler(async (req: AuthRequest, _res: Response, next: NextFunction) => {
  const token = bearerToken(req);
  if (!token) return next(new AppError("Access denied. No token provided", 401));

  let userId: string;
  try {
    userId = verifyAccessToken(token).id;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) return next(new AppError("Access token has expired", 401));
    return next(new AppError("Invalid access token", 401));
  }

  const user = await User.findById(userId);
  if (!user) return next(new AppError("The user belonging to this token no longer exists", 401));

  // Blocking inactive users arrives with `isActive` in Phase 2.
  req.user = { id: user.id, role: user.role, name: user.name, email: user.email };
  next();
});

// Restrict to specific roles
export const restrictTo =
  (...roles: string[]) =>
  (req: AuthRequest, _res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError("You do not have permission to perform this action", 403));
    }
    next();
  };
