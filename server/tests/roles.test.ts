import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../src/app";
import User from "../src/models/User.model";
import { createLimiter } from "../src/middleware/rateLimit.middleware";
import { errorHandler } from "../src/middleware/error.middleware";
import { PASSWORD, createUser, loginAs } from "./helpers/factory";

describe("inactive users", () => {
  it("cannot sign in", async () => {
    await createUser({ email: "inactive@example.com", isActive: false });
    const res = await request(app).post("/api/auth/login").send({ email: "inactive@example.com", password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.message).toMatch(/deactivated/);
  });

  it("are blocked on their next request after an admin deactivates them", async () => {
    const admin = await loginAs("admin");
    const host = await loginAs("host");
    const login = await request(app).post("/api/auth/login").send({ email: host.user.email, password: PASSWORD });
    const cookie = (login.headers["set-cookie"] as unknown as string[])[0];

    const off = await request(app).patch(`/api/users/${host.user.id}/status`).set(admin.auth).send({ isActive: false });
    expect(off.status).toBe(200);
    expect(off.body.data.isActive).toBe(false);

    expect((await request(app).get("/api/auth/me").set(host.auth)).status).toBe(403);
    expect((await request(app).post("/api/auth/refresh").set("Cookie", cookie)).status).toBe(403);

    const on = await request(app).patch(`/api/users/${host.user.id}/status`).set(admin.auth).send({ isActive: true });
    expect(on.status).toBe(200);
    expect((await request(app).get("/api/auth/me").set(host.auth)).status).toBe(200);
  });

  it("an admin cannot deactivate themselves or demote the last admin", async () => {
    const admin = await loginAs("admin");
    expect(
      (await request(app).patch(`/api/users/${admin.user.id}/status`).set(admin.auth).send({ isActive: false })).status,
    ).toBe(400);
    expect((await request(app).patch(`/api/users/${admin.user.id}`).set(admin.auth).send({ role: "host" })).status).toBe(
      400,
    );
  });
});

describe("role restrictions", () => {
  it("a receptionist cannot reach /users, except the host picker", async () => {
    const admin = await loginAs("admin");
    await createUser({ role: "host", name: "Hidden Host", email: "hidden@example.com", isActive: false });
    const activeHost = await loginAs("host", { name: "Visible Host" });
    const reception = await loginAs("receptionist");

    expect((await request(app).get("/api/users").set(reception.auth)).status).toBe(403);
    expect((await request(app).get("/api/users?role=admin").set(reception.auth)).status).toBe(403);
    expect((await request(app).post("/api/users/invite").set(reception.auth).send({})).status).toBe(403);
    expect((await request(app).get(`/api/users/${admin.user.id}`).set(reception.auth)).status).toBe(403);
    expect((await request(app).patch(`/api/users/${admin.user.id}/status`).set(reception.auth).send({ isActive: false })).status).toBe(403);

    const hosts = await request(app).get("/api/users?role=host").set(reception.auth);
    expect(hosts.status).toBe(200);
    expect(hosts.body.data.map((u: { name: string }) => u.name)).toEqual(["Visible Host"]);
    expect(Object.keys(hosts.body.data[0]).sort()).toEqual(["email", "id", "name", "role"]);
    expect(activeHost.user.id).toBe(hosts.body.data[0].id);
  });

  it("a host cannot reach users or visitors", async () => {
    const host = await loginAs("host");
    expect((await request(app).get("/api/users?role=host").set(host.auth)).status).toBe(403);
    expect((await request(app).get("/api/visitors").set(host.auth)).status).toBe(403);
    expect((await request(app).get("/api/users/me").set(host.auth)).status).toBe(200);
  });

  it("a receptionist can manage visitors", async () => {
    const reception = await loginAs("receptionist");
    const res = await request(app)
      .post("/api/visitors")
      .set(reception.auth)
      .send({ firstname: "Walk", lastname: "In", email: "walk@example.com", phone: "1", address: "x" });
    expect(res.status).toBe(201);
  });

  it("public registration no longer exists", async () => {
    const res = await request(app).post("/api/auth/register").send({ name: "Nope", email: "n@example.com", password: "Passw0rd!" });
    expect(res.status).toBe(404);
    expect(await User.exists({ email: "n@example.com" })).toBeNull();
  });
});

describe("host scoping on appointments", () => {
  it("hosts see and create only their own appointments", async () => {
    const admin = await loginAs("admin");
    const hostA = await loginAs("host", { name: "Host A" });
    const hostB = await loginAs("host", { name: "Host B" });

    const visitor = await request(app)
      .post("/api/visitors")
      .set(admin.auth)
      .send({ firstname: "Val", lastname: "Visitor", email: "val@example.com", phone: "1", address: "x" });
    const visitorId = visitor.body.data.id;

    const forA = await request(app)
      .post("/api/appointments")
      .set(admin.auth)
      .send({ visitorId, hostId: hostA.user.id, purpose: "For A", scheduledAt: "2026-12-20T01:00:00Z" });
    const forB = await request(app)
      .post("/api/appointments")
      .set(admin.auth)
      .send({ visitorId, hostId: hostB.user.id, purpose: "For B", scheduledAt: "2026-12-20T01:00:00Z" });

    const listA = await request(app).get("/api/appointments").set(hostA.auth);
    expect(listA.status).toBe(200);
    expect(listA.body.meta.total).toBe(1);
    expect(listA.body.data[0].purpose).toBe("For A");

    expect((await request(app).get(`/api/appointments/${forB.body.data.id}`).set(hostA.auth)).status).toBe(404);
    expect((await request(app).put(`/api/appointments/${forB.body.data.id}`).set(hostA.auth).send({ purpose: "Hijack" })).status).toBe(404);
    expect((await request(app).put(`/api/appointments/${forA.body.data.id}`).set(hostA.auth).send({ hostId: hostB.user.id })).status).toBe(403);
    expect((await request(app).delete(`/api/appointments/${forA.body.data.id}`).set(hostA.auth)).status).toBe(403);

    // A host creating an appointment is always the host, whatever the body says.
    const own = await request(app)
      .post("/api/appointments")
      .set(hostA.auth)
      .send({ visitorId, hostId: hostB.user.id, purpose: "Mine", scheduledAt: "2026-12-21T01:00:00Z" });
    expect(own.status).toBe(201);
    expect(own.body.data.hostId.name).toBe("Host A");
  });
});

describe("refresh cookie", () => {
  it("is httpOnly, SameSite=Lax and scoped to /api/auth", async () => {
    await createUser({ email: "cookie@example.com" });
    const res = await request(app).post("/api/auth/login").send({ email: "cookie@example.com", password: PASSWORD });
    const cookie = (res.headers["set-cookie"] as unknown as string[])[0];
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\/api\/auth/i);
  });

  it("records lastLoginAt", async () => {
    const user = await createUser({ email: "last@example.com" });
    await request(app).post("/api/auth/login").send({ email: "last@example.com", password: PASSWORD });
    expect((await User.findById(user.id))!.lastLoginAt).toBeInstanceOf(Date);
  });
});

describe("rate limiting", () => {
  it("returns 429 after the limit", async () => {
    const limited = express();
    limited.use(createLimiter(2, 60_000, { enabled: true }));
    limited.get("/", (_req, res) => {
      res.json({ ok: true });
    });
    limited.use(errorHandler);

    expect((await request(limited).get("/")).status).toBe(200);
    expect((await request(limited).get("/")).status).toBe(200);
    const blocked = await request(limited).get("/");
    expect(blocked.status).toBe(429);
    expect(blocked.body.success).toBe(false);
  });
});
