import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../src/app";
import { PASSWORD, createUser } from "./helpers/factory";

const refreshCookie = (res: request.Response): string | undefined => {
  const cookies = res.headers["set-cookie"] as unknown as string[] | undefined;
  return cookies?.find((c) => c.startsWith("refreshToken="));
};

describe("POST /api/auth/login", () => {
  it("returns an access token and the user, and sets an httpOnly refresh cookie", async () => {
    await createUser();
    const res = await request(app).post("/api/auth/login").send({ email: "ADMIN@example.com", password: PASSWORD });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.data.accessToken).toBe("string");
    expect(res.body.data.user).toMatchObject({ email: "admin@example.com", role: "admin" });
    expect(res.body.data.user.password).toBeUndefined();

    const cookie = refreshCookie(res);
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
  });

  it("rejects a wrong password with 401", async () => {
    await createUser();
    const res = await request(app).post("/api/auth/login").send({ email: "admin@example.com", password: "nope" });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: "Invalid credentials" });
  });

  it("rejects an invalid body with 400 and field errors", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "not-an-email" });
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    const fields = res.body.errors.map((e: { field: string }) => e.field);
    expect(fields).toEqual(expect.arrayContaining(["body.email", "body.password"]));
  });
});

describe("POST /api/auth/refresh", () => {
  it("issues a new access token from the refresh cookie (session survives a reload)", async () => {
    await createUser();
    const login = await request(app).post("/api/auth/login").send({ email: "admin@example.com", password: PASSWORD });
    const cookie = refreshCookie(login)!;

    const res = await request(app).post("/api/auth/refresh").set("Cookie", cookie);
    expect(res.status).toBe(200);
    expect(typeof res.body.data.accessToken).toBe("string");
    expect(res.body.data.user.email).toBe("admin@example.com");

    const me = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${res.body.data.accessToken}`);
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe("admin@example.com");
  });

  it("returns 401 without a cookie", async () => {
    const res = await request(app).post("/api/auth/refresh");
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("returns 401 for a tampered cookie and clears it", async () => {
    const res = await request(app).post("/api/auth/refresh").set("Cookie", "refreshToken=garbage");
    expect(res.status).toBe(401);
    expect(refreshCookie(res)).toMatch(/refreshToken=;/);
  });
});

describe("POST /api/auth/logout", () => {
  it("clears the refresh cookie", async () => {
    const res = await request(app).post("/api/auth/logout");
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(refreshCookie(res)).toMatch(/refreshToken=;/);
  });
});

describe("protect middleware", () => {
  it("rejects requests without a token", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
  });

  it("rejects a malformed token", async () => {
    const res = await request(app).get("/api/auth/me").set("Authorization", "Bearer not.a.jwt");
    expect(res.status).toBe(401);
  });
});
