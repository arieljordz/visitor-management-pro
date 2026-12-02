// models/UserToken.model.ts
// Single-use invite / password-reset tokens. Only the sha256 hash is stored.
import mongoose, { Document, Schema } from "mongoose";

export const USER_TOKEN_TYPES = ["invite", "reset"] as const;
export type UserTokenType = (typeof USER_TOKEN_TYPES)[number];

export interface IUserTokenDocument extends Document {
  userId: mongoose.Types.ObjectId;
  type: UserTokenType;
  tokenHash: string;
  expiresAt: Date;
  usedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userTokenSchema = new Schema<IUserTokenDocument>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: { type: String, enum: USER_TOKEN_TYPES, required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    usedAt: { type: Date },
  },
  { timestamps: true },
);

// MongoDB removes expired tokens on its own.
userTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model<IUserTokenDocument>("UserToken", userTokenSchema);
