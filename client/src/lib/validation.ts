// lib/validation.ts
// Client-side zod rules that mirror the server schemas.
import { z } from "zod";

export const emailField = z.string().trim().min(1, "Email is required").email("Enter a valid email address");

export const PASSWORD_HINT = "At least 8 characters, with an uppercase letter, a lowercase letter and a number.";

export const newPasswordField = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .max(128, "Password is too long")
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, "Use an uppercase letter, a lowercase letter and a number");

/** New password + confirmation, for invite, reset and change-password forms. */
export const newPasswordSchema = z
  .object({ password: newPasswordField, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const nameField = z.string().trim().min(2, "Name must be at least 2 characters").max(50, "Name is too long");
