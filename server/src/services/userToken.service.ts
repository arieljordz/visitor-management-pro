// services/userToken.service.ts
// Random 32-byte tokens for invites and password resets. The raw token goes in the email
// link only; the database keeps its sha256 hash, an expiry and when it was used.
import crypto from "crypto";
import { Types } from "mongoose";
import UserToken, { IUserTokenDocument, UserTokenType } from "../models/UserToken.model";

/** How long each kind of link works, in ms. */
export const TOKEN_TTL: Record<UserTokenType, number> = {
  invite: 72 * 60 * 60 * 1000, // 72 hours
  reset: 60 * 60 * 1000, // 1 hour
};

/** What is stored and looked up, so a leaked database holds no working links. */
export const hashToken = (raw: string) => crypto.createHash("sha256").update(raw).digest("hex");

/** Issues a new token and invalidates any earlier unused one of the same type for the user. */
export const issueToken = async (userId: string | Types.ObjectId, type: UserTokenType): Promise<string> => {
  await UserToken.deleteMany({ userId, type, usedAt: { $exists: false } });
  const raw = crypto.randomBytes(32).toString("base64url");
  await UserToken.create({
    userId,
    type,
    tokenHash: hashToken(raw),
    expiresAt: new Date(Date.now() + TOKEN_TTL[type]),
  });
  return raw;
};

/** Returns the token record if it exists, matches the type, is unused and unexpired. */
export const findValidToken = async (raw: string, type: UserTokenType): Promise<IUserTokenDocument | null> => {
  if (!raw) return null;
  return UserToken.findOne({
    tokenHash: hashToken(raw),
    type,
    usedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  });
};

/** Marks the token used atomically, so the same link cannot be used twice. */
export const consumeToken = async (raw: string, type: UserTokenType): Promise<IUserTokenDocument | null> =>
  UserToken.findOneAndUpdate(
    { tokenHash: hashToken(raw), type, usedAt: { $exists: false }, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
    { new: true },
  );
