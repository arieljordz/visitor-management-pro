// services/auth.service.ts
import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import { CookieOptions } from "express";
import { env } from "../config/env";
import User, { IUserDocument } from "../models/User.model";
import { AppError } from "../middleware/error.middleware";

export interface TokenPayload extends JwtPayload {
  id: string;
}

export const REFRESH_COOKIE = "refreshToken";

export const signAccessToken = (id: string): string =>
  jwt.sign({ id }, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"] });

export const signRefreshToken = (id: string): string =>
  jwt.sign({ id }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions["expiresIn"],
  });

export const verifyAccessToken = (token: string): TokenPayload =>
  jwt.verify(token, env.JWT_SECRET) as TokenPayload;

export const verifyRefreshToken = (token: string): TokenPayload =>
  jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;

export const refreshCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "strict",
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
});

/** Clearing a cookie needs the same options it was set with, minus maxAge. */
export const clearRefreshCookieOptions = (): CookieOptions => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { maxAge, ...rest } = refreshCookieOptions();
  return rest;
};

export const authenticate = async (email: string, password: string): Promise<IUserDocument> => {
  const user = await User.findOne({ email }).select("+password");
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError("Invalid credentials", 401);
  }
  if (!user.isEmailVerified) {
    // Removed in Phase 2 (invites set isEmailVerified).
    throw new AppError("Please verify your email before logging in", 403);
  }
  return user;
};

export const userFromRefreshToken = async (token: string | undefined): Promise<IUserDocument> => {
  if (!token) throw new AppError("No refresh token provided", 401);
  let decoded: TokenPayload;
  try {
    decoded = verifyRefreshToken(token);
  } catch {
    throw new AppError("Invalid or expired refresh token", 401);
  }
  const user = await User.findById(decoded.id);
  if (!user) throw new AppError("Invalid or expired refresh token", 401);
  return user;
};
