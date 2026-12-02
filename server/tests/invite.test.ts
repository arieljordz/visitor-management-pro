import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import UserToken from "../src/models/UserToken.model";
import { setEmailProvider } from "../src/services/email";
import { hashToken } from "../src/services/userToken.service";
import { MemoryEmailProvider, loginAs, refreshCookie, useMemoryEmail } from "./helpers/factory";

let mail: MemoryEmailProvider;
let admin: Awaited<ReturnType<typeof loginAs>>;

beforeEach(async () => {
  mail = useMemoryEmail();
  admin = await loginAs("admin");
});

afterEach(() => setEmailProvider(null));

const invite = (body: Record<string, unknown>) =>
  request(app).post("/api/users/invite").set(admin.auth).send(body);

describe("invite flow", () => {
  it("admin invites a host, who sets a password from the emailed link and can sign in", async () => {
    const res = await invite({ name: "Hugo Host", email: "Hugo@Example.com", role: "host" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ email: "hugo@example.com", role: "host", isActive: true, invitePending: true });

    expect(mail.sent).toHaveLength(1);
    expect(mail.last().to).toBe("hugo@example.com");
    const token = mail.lastToken("accept-invite");

    // The raw token is not stored, only its hash.
    expect(await UserToken.exists({ tokenHash: token })).toBeNull();
    expect(await UserToken.exists({ tokenHash: hashToken(token) })).not.toBeNull();

    // An invited user cannot sign in before accepting.
    const early = await request(app).post("/api/auth/login").send({ email: "hugo@example.com", password: "Whatever1" });
    expect(early.status).toBe(401);

    const preview = await request(app).get(`/api/auth/invite/${token}`);
    expect(preview.status).toBe(200);
    expect(preview.body.data).toMatchObject({ name: "Hugo Host", email: "hugo@example.com", role: "host" });

    const accepted = await request(app).post("/api/auth/accept-invite").send({ token, password: "NewPassw0rd" });
    expect(accepted.status).toBe(200);
    expect(accepted.body.data.user).toMatchObject({ email: "hugo@example.com", isEmailVerified: true });
    expect(typeof accepted.body.data.accessToken).toBe("string");
    expect(refreshCookie(accepted)).toBeDefined();

    const login = await request(app).post("/api/auth/login").send({ email: "hugo@example.com", password: "NewPassw0rd" });
    expect(login.status).toBe(200);
    expect(login.body.data.user.role).toBe("host");
  });

  it("an invite link works only once", async () => {
    await invite({ name: "Once Only", email: "once@example.com", role: "receptionist" });
    const token = mail.lastToken("accept-invite");

    expect((await request(app).post("/api/auth/accept-invite").send({ token, password: "NewPassw0rd" })).status).toBe(200);
    const again = await request(app).post("/api/auth/accept-invite").send({ token, password: "Another1x" });
    expect(again.status).toBe(400);
    expect((await request(app).get(`/api/auth/invite/${token}`)).status).toBe(400);
  });

  it("rejects an expired invite", async () => {
    await invite({ name: "Late Comer", email: "late@example.com", role: "host" });
    const token = mail.lastToken("accept-invite");
    await UserToken.updateOne({ tokenHash: hashToken(token) }, { $set: { expiresAt: new Date(Date.now() - 1000) } });

    const res = await request(app).post("/api/auth/accept-invite").send({ token, password: "NewPassw0rd" });
    expect(res.status).toBe(400);
  });

  it("rejects a weak password", async () => {
    await invite({ name: "Weak Pass", email: "weak@example.com", role: "host" });
    const token = mail.lastToken("accept-invite");
    const res = await request(app).post("/api/auth/accept-invite").send({ token, password: "short" });
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe("body.password");
  });

  it("resending replaces the old link", async () => {
    const created = await invite({ name: "Resend Me", email: "resend@example.com", role: "host" });
    const first = mail.lastToken("accept-invite");

    const resent = await request(app).post(`/api/users/${created.body.data.id}/resend-invite`).set(admin.auth);
    expect(resent.status).toBe(200);
    const second = mail.lastToken("accept-invite");
    expect(second).not.toBe(first);

    expect((await request(app).get(`/api/auth/invite/${first}`)).status).toBe(400);
    expect((await request(app).get(`/api/auth/invite/${second}`)).status).toBe(200);
  });

  it("cannot resend to someone who already accepted", async () => {
    const created = await invite({ name: "Done Already", email: "done@example.com", role: "host" });
    await request(app).post("/api/auth/accept-invite").send({ token: mail.lastToken("accept-invite"), password: "NewPassw0rd" });
    const res = await request(app).post(`/api/users/${created.body.data.id}/resend-invite`).set(admin.auth);
    expect(res.status).toBe(400);
  });

  it("rejects a duplicate email and an unknown role", async () => {
    await invite({ name: "First One", email: "dup@example.com", role: "host" });
    expect((await invite({ name: "Second One", email: "dup@example.com", role: "host" })).status).toBe(409);
    expect((await invite({ name: "Bad Role", email: "bad@example.com", role: "superuser" })).status).toBe(400);
  });

  it("an email failure does not fail the invite", async () => {
    setEmailProvider({
      name: "broken",
      send: async () => {
        throw new Error("SMTP down");
      },
    });
    const res = await invite({ name: "No Mail", email: "nomail@example.com", role: "host" });
    expect(res.status).toBe(201);
  });
});
