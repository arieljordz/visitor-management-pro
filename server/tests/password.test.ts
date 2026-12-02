import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import { setEmailProvider } from "../src/services/email";
import { MemoryEmailProvider, PASSWORD, createUser, loginAs, refreshCookie, useMemoryEmail } from "./helpers/factory";

let mail: MemoryEmailProvider;

beforeEach(() => {
  mail = useMemoryEmail();
});

afterEach(() => setEmailProvider(null));

describe("forgot / reset password", () => {
  it("emails a reset link and lets the user set a new password; old sessions are revoked", async () => {
    const session = await loginAs("host", { email: "forgot@example.com" });
    const oldCookie = refreshCookie(
      await request(app).post("/api/auth/login").send({ email: "forgot@example.com", password: PASSWORD }),
    )!;

    const res = await request(app).post("/api/auth/forgot-password").send({ email: "forgot@example.com" });
    expect(res.status).toBe(200);
    expect(mail.sent).toHaveLength(1);
    const token = mail.lastToken("reset-password");

    const reset = await request(app).post("/api/auth/reset-password").send({ token, password: "Brand1New" });
    expect(reset.status).toBe(200);

    // New password works, old one does not.
    expect((await request(app).post("/api/auth/login").send({ email: "forgot@example.com", password: "Brand1New" })).status).toBe(200);
    expect((await request(app).post("/api/auth/login").send({ email: "forgot@example.com", password: PASSWORD })).status).toBe(401);

    // Tokens issued before the reset no longer work.
    expect((await request(app).get("/api/auth/me").set(session.auth)).status).toBe(401);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", oldCookie)).status).toBe(401);

    // The link is single use.
    expect((await request(app).post("/api/auth/reset-password").send({ token, password: "Another1x" })).status).toBe(400);
  });

  it("answers the same for an unknown email and sends nothing", async () => {
    const known = await createUser({ email: "known@example.com" });
    const a = await request(app).post("/api/auth/forgot-password").send({ email: known.email });
    const b = await request(app).post("/api/auth/forgot-password").send({ email: "nobody@example.com" });
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.body).toEqual(a.body);
    expect(mail.sent).toHaveLength(1);
  });

  it("does not send a reset link to a deactivated user", async () => {
    await createUser({ email: "off@example.com", isActive: false });
    const res = await request(app).post("/api/auth/forgot-password").send({ email: "off@example.com" });
    expect(res.status).toBe(200);
    expect(mail.sent).toHaveLength(0);
  });

  it("rejects a made-up token", async () => {
    const res = await request(app)
      .post("/api/auth/reset-password")
      .send({ token: "x".repeat(43), password: "Brand1New" });
    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/users/me/password", () => {
  it("changes the password, keeps this session and revokes the others", async () => {
    const other = await loginAs("receptionist", { email: "change@example.com" });

    const login = await request(app).post("/api/auth/login").send({ email: "change@example.com", password: PASSWORD });
    const auth = { Authorization: `Bearer ${login.body.data.accessToken}` };

    const res = await request(app)
      .patch("/api/users/me/password")
      .set(auth)
      .send({ currentPassword: PASSWORD, newPassword: "Changed1x", confirmNewPassword: "Changed1x" });
    expect(res.status).toBe(200);
    const fresh = { Authorization: `Bearer ${res.body.data.accessToken}` };
    expect(refreshCookie(res)).toBeDefined();

    expect((await request(app).get("/api/auth/me").set(fresh)).status).toBe(200);
    expect((await request(app).get("/api/auth/me").set(other.auth)).status).toBe(401);
    expect((await request(app).get("/api/auth/me").set(auth)).status).toBe(401);
  });

  it("rejects a wrong current password and a mismatched confirmation", async () => {
    const { auth } = await loginAs("host");
    const wrong = await request(app)
      .patch("/api/users/me/password")
      .set(auth)
      .send({ currentPassword: "nope", newPassword: "Changed1x", confirmNewPassword: "Changed1x" });
    expect(wrong.status).toBe(400);

    const mismatch = await request(app)
      .patch("/api/users/me/password")
      .set(auth)
      .send({ currentPassword: PASSWORD, newPassword: "Changed1x", confirmNewPassword: "Changed2x" });
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.errors[0].field).toBe("body.confirmNewPassword");
  });
});

describe("GET/PATCH /api/users/me", () => {
  it("returns and updates the current user's profile, ignoring role changes", async () => {
    const { auth } = await loginAs("host", { name: "Old Name" });
    expect((await request(app).get("/api/users/me").set(auth)).body.data.name).toBe("Old Name");

    const res = await request(app).patch("/api/users/me").set(auth).send({ name: "New Name", role: "admin" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ name: "New Name", role: "host" });
    expect(res.body.data.password).toBeUndefined();
    expect(res.body.data.tokenVersion).toBeUndefined();
  });
});
