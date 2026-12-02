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

/** Optional text: blank is allowed (the server treats "" as not given, or as "clear it" on edit). */
const optionalText = (max: number, label: string) => z.string().trim().max(max, `${label} is too long`);

/** A visitor's details, mirroring server/src/schemas/visitor.schemas.ts. Only the name is required. */
export const visitorSchema = z.object({
  firstname: z.string().trim().min(1, "First name is required").max(50, "First name is too long"),
  middlename: optionalText(50, "Middle name"),
  lastname: z.string().trim().min(1, "Last name is required").max(50, "Last name is too long"),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email address")]),
  phone: optionalText(20, "Phone"),
  address: optionalText(200, "Address"),
  company: optionalText(100, "Company"),
});
export type VisitorFormValues = z.infer<typeof visitorSchema>;

export const emptyVisitor: VisitorFormValues = {
  firstname: "",
  middlename: "",
  lastname: "",
  email: "",
  phone: "",
  address: "",
  company: "",
};
