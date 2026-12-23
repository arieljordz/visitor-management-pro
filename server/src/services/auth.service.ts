// services/auth.service.ts
// Sign-in, tokens, password reset and invites. Access and refresh tokens carry the user's
// tokenVersion; raising it revokes every token issued before.
import jwt, { JwtPayload, SignOptions } from "jsonwebtoken";
import { CookieOptions } from "express";
import { env } from "../config/env";
import User, { IUserDocument } from "../models/User.model";
import { AppError } from "../middleware/error.middleware";
import { consumeToken, findValidToken, issueToken, TOKEN_TTL } from "./userToken.service";
import { sendEmail } from "./email";
import { resetPasswordEmail } from "./email/templates";

export interface TokenPayload extends JwtPayload {
  id: string;
  /** User.tokenVersion at issue time; a mismatch means the token was revoked. */
  tv: number;
}

export const REFRESH_COOKIE = "refreshToken";
export const REFRESH_COOKIE_PATH = "/api/auth";

type TokenUser = Pick<IUserDocument, "id" | "tokenVersion">;

/** Short-lived; the client keeps it in memory and sends it as a Bearer token. */
export const signAccessToken = (user: TokenUser): string =>
  jwt.sign({ id: user.id, tv: user.tokenVersion ?? 0 }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });

/** Long-lived; only ever sent as the httpOnly cookie, and signed with its own secret. */
export const signRefreshToken = (user: TokenUser): string =>
  jwt.sign({ id: user.id, tv: user.tokenVersion ?? 0 }, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions["expiresIn"],
  });

export const verifyAccessToken = (token: string): TokenPayload => jwt.verify(token, env.JWT_SECRET) as TokenPayload;

export const verifyRefreshToken = (token: string): TokenPayload =>
  jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;

/**
 * httpOnly refresh cookie, scoped to /api/auth. sameSite=lax works because in production the
 * browser only talks to the web app origin (its /api rewrite), and in dev both apps are on localhost.
 */
export const refreshCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: "lax",
  path: REFRESH_COOKIE_PATH,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
});

/** Options to clear the cookie: same attributes, no maxAge. Also clears the pre-Phase-2 cookie on path "/". */
export const clearRefreshCookies = (res: { clearCookie: (name: string, opts: CookieOptions) => unknown }) => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { maxAge, ...current } = refreshCookieOptions();
  res.clearCookie(REFRESH_COOKIE, current);
  res.clearCookie(REFRESH_COOKIE, { ...current, path: "/" });
};

export const accountDisabled = () => new AppError("Your account has been deactivated. Contact an administrator.", 403);

/** Checks email and password. An unknown email and a wrong password give the same error. */
export const authenticate = async (email: string, password: string): Promise<IUserDocument> => {
  const user = await User.findOne({ email }).select("+password");
  if (!user || !(await user.comparePassword(password))) {
    throw new AppError("Invalid credentials", 401);
  }
  if (!user.isActive) throw accountDisabled();

  user.lastLoginAt = new Date();
  await user.save({ validateModifiedOnly: true });
  return user;
};

/** The user behind a refresh cookie, or 401 if it is missing, expired or revoked. */
export const userFromRefreshToken = async (token: string | undefined): Promise<IUserDocument> => {
  const invalid = () => new AppError("Invalid or expired refresh token", 401);
  if (!token) throw new AppError("No refresh token provided", 401);

  let decoded: TokenPayload;
  try {
    decoded = verifyRefreshToken(token);
  } catch {
    throw invalid();
  }
  const user = await User.findById(decoded.id);
  if (!user || (decoded.tv ?? -1) !== user.tokenVersion) throw invalid();
  if (!user.isActive) throw accountDisabled();
  return user;
};

// ---------------- Password reset ----------------

/** Always resolves the same way whether or not the email exists (no account enumeration). */
export const requestPasswordReset = async (email: string): Promise<void> => {
  const user = await User.findOne({ email });
  if (!user || !user.isActive) return;

  const raw = await issueToken(user.id, "reset");
  void sendEmail(
    resetPasswordEmail({
      to: user.email,
      name: user.name,
      link: `${env.APP_URL}/reset-password/${raw}`,
      expiresInMinutes: TOKEN_TTL.reset / 60_000,
    }),
  );
};

/** Uses up a reset link and signs out every session. */
export const resetPassword = async (rawToken: string, password: string): Promise<void> => {
  const token = await consumeToken(rawToken, "reset");
  if (!token) throw new AppError("This reset link is invalid or has expired", 400);

  const user = await User.findById(token.userId).select("+password");
  if (!user || !user.isActive) throw new AppError("This reset link is invalid or has expired", 400);

  user.password = password;
  user.tokenVersion += 1; // signs out every existing session
  await user.save();
};

// ---------------- Invites ----------------

/** Who an invite link is for, without using it up. */
export const getInvite = async (rawToken: string) => {
  const token = await findValidToken(rawToken, "invite");
  const user = token ? await User.findById(token.userId) : null;
  if (!token || !user || !user.isActive) throw new AppError("This invite link is invalid or has expired", 400);
  return { name: user.name, email: user.email, role: user.role, expiresAt: token.expiresAt };
};

/** Uses up an invite link: sets the password and confirms the email address. */
export const acceptInvite = async (rawToken: string, password: string, name?: string): Promise<IUserDocument> => {
  const token = await consumeToken(rawToken, "invite");
  if (!token) throw new AppError("This invite link is invalid or has expired", 400);

  const user = await User.findById(token.userId).select("+password");
  if (!user || !user.isActive) throw new AppError("This invite link is invalid or has expired", 400);

  if (name) user.name = name;
  user.password = password;
  user.isEmailVerified = true;
  user.tokenVersion += 1;
  user.lastLoginAt = new Date();
  await user.save();
  return user;
};
