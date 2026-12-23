// schemas/auth.schemas.ts
// Request rules for /api/auth, and the password rule used everywhere.
import { z } from "zod";
import { email } from "../utils/validators";

export const strongPassword = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(128, "Password is too long")
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, "Password must contain an uppercase letter, a lowercase letter and a number");

const rawToken = z.string().trim().min(20, "Invalid token").max(200, "Invalid token");

export const loginSchema = { body: z.object({ email, password: z.string().min(1, "Password is required").max(128) }) };

export const forgotPasswordSchema = { body: z.object({ email }) };

export const resetPasswordSchema = { body: z.object({ token: rawToken, password: strongPassword }) };

export const inviteTokenSchema = { params: z.object({ token: rawToken }) };

export const acceptInviteSchema = {
  body: z.object({ token: rawToken, password: strongPassword, name: z.string().trim().min(2).max(50).optional() }),
};
