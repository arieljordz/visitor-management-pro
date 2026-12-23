// schemas/user.schemas.ts
// Request rules for /api/users.
import { z } from "zod";
import { email, idParams, listQuery } from "../utils/validators";
import { strongPassword } from "./auth.schemas";
import { USER_ROLES } from "../types/user.types";

const role = z.enum(USER_ROLES);
const name = z.string().trim().min(2, "Name must be between 2 and 50 characters").max(50);
const booleanString = z.enum(["true", "false"]).transform((v) => v === "true");

export const listUsersSchema = {
  query: listQuery(["createdAt", "name", "email", "role", "lastLoginAt"]).extend({
    role: role.optional(),
    isActive: booleanString.optional(),
  }),
};

export const userIdSchema = { params: idParams };

export const inviteUserSchema = { body: z.object({ name, email, role }) };

export const updateUserSchema = {
  params: idParams,
  body: z
    .object({ name, email, role })
    .partial()
    .refine((b) => Object.keys(b).length > 0, { message: "Nothing to update" }),
};

export const setStatusSchema = { params: idParams, body: z.object({ isActive: z.boolean() }) };

export const updateMeSchema = {
  body: z
    .object({ name, avatar: z.string().trim().url().or(z.literal("")) })
    .partial()
    .refine((b) => Object.keys(b).length > 0, { message: "Nothing to update" }),
};

export const changePasswordSchema = {
  body: z
    .object({
      currentPassword: z.string().min(1, "Current password is required").max(128),
      newPassword: strongPassword,
      confirmNewPassword: z.string(),
    })
    .refine((b) => b.newPassword === b.confirmNewPassword, {
      message: "Password confirmation does not match new password",
      path: ["confirmNewPassword"],
    })
    .refine((b) => b.newPassword !== b.currentPassword, {
      message: "The new password must be different from the current one",
      path: ["newPassword"],
    }),
};
