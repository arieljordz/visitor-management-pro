import { z } from "zod";
import { email, idParams, listQuery } from "../utils/validators";
import { strongPassword } from "./auth.schemas";

const role = z.enum(["user", "admin"]);
const name = z.string().trim().min(2, "Name must be between 2 and 50 characters").max(50);

export const listUsersSchema = { query: listQuery(["createdAt", "name", "email", "role"]) };

export const userIdSchema = { params: idParams };

export const createUserSchema = {
  body: z.object({ name, email, role: role.default("user"), avatar: z.string().url().optional().or(z.literal("")) }),
};

export const updateUserSchema = {
  params: idParams,
  body: z
    .object({ name, email, role, avatar: z.string().url().or(z.literal("")), isEmailVerified: z.boolean() })
    .partial(),
};

export const toggleStatusSchema = { params: idParams, body: z.object({ isActive: z.boolean() }) };

export const updateProfileSchema = {
  body: z.object({ name, email, avatar: z.string().url().or(z.literal("")) }).partial(),
};

export const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, "Current password is required"),
      newPassword: strongPassword,
      confirmNewPassword: z.string(),
    })
    .refine((b) => b.newPassword === b.confirmNewPassword, {
      message: "Password confirmation does not match new password",
      path: ["confirmNewPassword"],
    }),
};

export const deleteAccountSchema = {
  body: z.object({ password: z.string().min(1, "Please provide your password to confirm deletion") }),
};
