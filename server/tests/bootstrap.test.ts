import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import Site from "../src/models/Site.model";
import User from "../src/models/User.model";
import { setEmailProvider, type EmailMessage } from "../src/services/email";
import { bootstrapAdmin } from "../src/services/bootstrap.service";
import { createUser, useMemoryEmail, type MemoryEmailProvider } from "./helpers/factory";

let email: MemoryEmailProvider;

beforeEach(() => {
  email = useMemoryEmail();
});

describe("bootstrapAdmin", () => {
  it("creates the site and an admin who sets a password from the emailed invite", async () => {
    const result = await bootstrapAdmin({ email: " Ann@Example.com ", name: "Ann Admin", siteName: "Head Office", timezone: "Asia/Manila" });
    expect(result).toMatchObject({ siteCreated: true, delivered: true });
    expect(result.site).toMatchObject({ name: "Head Office", timezone: "Asia/Manila" });

    const user = (await User.findOne({ email: "ann@example.com" }).select("+password"))!;
    expect(user).toMatchObject({ role: "admin", isActive: true, name: "Ann Admin" });
    expect(user.password).toBeFalsy();
    expect(String(user.siteId)).toBe(String(result.site._id));

    expect(email.last().to).toBe("ann@example.com");
    const token = email.lastToken("accept-invite");
    const accepted = await request(app).post("/api/auth/accept-invite").send({ token, password: "Str0ng-pass!" });
    expect(accepted.status).toBe(200);
    const login = await request(app).post("/api/auth/login").send({ email: "ann@example.com", password: "Str0ng-pass!" });
    expect(login.body.data.user.role).toBe("admin");
  });

  it("uses the existing site and ignores the site answers", async () => {
    await Site.create({ name: "Existing", timezone: "Europe/London" });
    const result = await bootstrapAdmin({ email: "b@example.com", name: "B", siteName: "Ignored", timezone: "Asia/Manila" });
    expect(result.siteCreated).toBe(false);
    expect(result.site).toMatchObject({ name: "Existing", timezone: "Europe/London" });
  });

  it("refuses once an active admin exists, or for a taken email", async () => {
    await createUser({ role: "admin", email: "first@example.com" });
    await expect(bootstrapAdmin({ email: "second@example.com", name: "Second" })).rejects.toMatchObject({ statusCode: 409 });

    await User.updateOne({ email: "first@example.com" }, { role: "host" });
    await expect(bootstrapAdmin({ email: "first@example.com", name: "Again" })).rejects.toMatchObject({ statusCode: 409 });
    expect(await User.countDocuments({ role: "admin" })).toBe(0);
  });

  it("rejects a bad email or time zone before writing anything", async () => {
    await expect(bootstrapAdmin({ email: "nope", name: "X" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(bootstrapAdmin({ email: "x@example.com", name: "X", timezone: "Mars/Base" })).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(await User.countDocuments()).toBe(0);
    expect(await Site.countDocuments()).toBe(0);
  });

  it("still creates the admin and hands back the link when the email fails", async () => {
    setEmailProvider({
      name: "broken",
      send: async (_m: EmailMessage) => {
        throw new Error("smtp down");
      },
    });
    const result = await bootstrapAdmin({ email: "c@example.com", name: "C" });
    expect(result.delivered).toBe(false);
    expect(result.link).toMatch(/\/accept-invite\/[A-Za-z0-9_-]+$/);
    expect(await User.exists({ email: "c@example.com" })).toBeTruthy();
  });
});
