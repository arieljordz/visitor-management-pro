import { z } from "zod";
import { email } from "../utils/validators";

const strongPassword = z
  .string()
  .min(6, "Password must be at least 6 characters long")
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, "Password must contain an uppercase letter, a lowercase letter and a number");

export const loginSchema = { body: z.object({ email, password: z.string().min(1, "Password is required") }) };

export const registerSchema = {
  body: z.object({ name: z.string().trim().min(2).max(50), email, password: strongPassword }),
};

export { strongPassword };
