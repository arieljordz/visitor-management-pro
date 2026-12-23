// config/env.ts
// Parses and validates process.env once at startup. Import `env` instead of reading process.env.
import "dotenv/config";
import { z } from "zod";

const csv = (value: string | undefined) =>
  (value ?? "")
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean);

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default("mongodb://localhost:27017/vms-db"),
  CLIENT_URLS: z.string().optional(),
  CLIENT_URL: z.string().optional(), // legacy single origin, used when CLIENT_URLS is not set
  APP_URL: z.string().url().default("http://localhost:8080"),
  /** Number of proxy hops in front of the app (Express "trust proxy"). */
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 characters"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
  EMAIL_PROVIDER: z.enum(["console", "resend"]).default("console"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  /** Set by Render on its machines. */
  RENDER: z.string().optional(),
}).superRefine((v, ctx) => {
  // A hosted API in development mode returns stack traces and allows localhost origins.
  if (v.RENDER && v.NODE_ENV !== "production") {
    ctx.addIssue({ code: "custom", path: ["NODE_ENV"], message: "must be production on Render" });
  }
  // Resend needs both; a blank value in .env counts as missing.
  if (v.EMAIL_PROVIDER !== "resend") return;
  if (!v.RESEND_API_KEY?.trim()) {
    ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "required when EMAIL_PROVIDER=resend" });
  }
  if (!v.EMAIL_FROM?.trim()) {
    ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: 'required when EMAIL_PROVIDER=resend (e.g. "VMS <noreply@your-domain>")' });
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
  // Names only, never values.
  console.error(`Invalid environment configuration:\n${issues}`);
  process.exit(1);
}

const raw = parsed.data;

const clientUrls = csv(raw.CLIENT_URLS ?? raw.CLIENT_URL);
if (raw.NODE_ENV !== "production" && !clientUrls.includes("http://localhost:8080")) {
  clientUrls.push("http://localhost:8080");
}

/** The validated settings. The app exits at startup when one is missing or invalid. */
export const env = {
  ...raw,
  clientUrls,
  isProduction: raw.NODE_ENV === "production",
  isTest: raw.NODE_ENV === "test",
};

export type Env = typeof env;
