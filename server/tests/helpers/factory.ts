import request from "supertest";
import app from "../../src/app";
import { randomBytes } from "crypto";
import User from "../../src/models/User.model";
import Visit from "../../src/models/Visit.model";
import Visitor from "../../src/models/Visitor.model";
import { setEmailProvider, type EmailMessage, type EmailProvider } from "../../src/services/email";
import type { UserRole } from "../../src/types/user.types";
import { ensureDefaultSite } from "../../src/services/site.service";

/** The test site (created on first use; collections are wiped after each test). */
export const testSite = async () => (await ensureDefaultSite()).site;

export const PASSWORD = "Passw0rd!";

export const createUser = async (overrides: Record<string, unknown> = {}) =>
  User.create({
    name: "Admin User",
    email: "admin@example.com",
    password: PASSWORD,
    role: "admin",
    isEmailVerified: true,
    siteId: (await testSite())._id,
    ...overrides,
  });

/** Signs in and returns the user, token and an Authorization header. */
export const loginAs = async (role: UserRole = "admin", overrides: Record<string, unknown> = {}) => {
  const user = await createUser({
    role,
    name: `${role[0].toUpperCase()}${role.slice(1)} User`,
    email: `${role}-${Math.random().toString(36).slice(2, 8)}@example.com`,
    ...overrides,
  });
  const res = await request(app).post("/api/auth/login").send({ email: user.email, password: PASSWORD });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${res.body.message}`);
  const token = res.body.data.accessToken as string;
  return { user, token, auth: { Authorization: `Bearer ${token}` } };
};

/** Creates "admin@example.com" (kept for older tests) and signs in. */
export const loginAsAdmin = () => loginAs("admin", { name: "Admin User", email: "admin@example.com" });

/** Captures emails in memory instead of printing them. */
export class MemoryEmailProvider implements EmailProvider {
  readonly name = "memory";
  sent: EmailMessage[] = [];
  async send(message: EmailMessage) {
    this.sent.push(message);
  }
  last() {
    return this.sent[this.sent.length - 1];
  }
  /** Token from the last link like /accept-invite/<token> or /reset-password/<token>. */
  lastToken(kind: "accept-invite" | "reset-password") {
    const match = this.last()?.text.match(new RegExp(`/${kind}/([A-Za-z0-9_-]+)`));
    if (!match) throw new Error(`no ${kind} link in the last email`);
    return match[1];
  }
}

export const useMemoryEmail = () => {
  const provider = new MemoryEmailProvider();
  setEmailProvider(provider);
  return provider;
};

export const refreshCookie = (res: request.Response): string | undefined => {
  const cookies = res.headers["set-cookie"] as unknown as string[] | undefined;
  return cookies?.find((c) => c.startsWith("refreshToken=") && !c.startsWith("refreshToken=;"));
};

/** A visit in any state, written straight to the database (no transitions, no email). */
export const insertVisit = async (fields: {
  siteId: unknown;
  hostId: unknown;
  visitor?: Record<string, unknown>;
  status?: string;
  expectedAt?: Date | null;
  checkInAt?: Date | null;
  checkOutAt?: Date | null;
  type?: "pre_registered" | "walk_in";
  purpose?: string;
  autoCheckedOut?: boolean;
}) => {
  const { visitor, siteId, ...rest } = fields;
  const v = await Visitor.create({ firstname: "Vic", lastname: "Visitor", siteId, ...visitor });
  return Visit.create({
    siteId,
    visitorId: v._id,
    purpose: "Meeting",
    type: "pre_registered",
    qrToken: randomBytes(16).toString("hex"),
    ...rest,
  });
};
