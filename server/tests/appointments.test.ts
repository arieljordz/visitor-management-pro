import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import { createUser, loginAsAdmin } from "./helpers/factory";

let auth: { Authorization: string };
let adminId: string;

const addVisitor = async (firstname: string, company: string) => {
  const res = await request(app)
    .post("/api/visitors")
    .set(auth)
    .send({ firstname, lastname: "Tester", email: `${firstname.toLowerCase()}@example.com`, phone: "0917", address: "x", company });
  return res.body.data.id as string;
};

beforeEach(async () => {
  const session = await loginAsAdmin();
  auth = session.auth;
  adminId = session.user.id;
});

describe("appointments", () => {
  it("searches by the referenced visitor's name and company", async () => {
    const alice = await addVisitor("Alice", "Initech");
    const bob = await addVisitor("Bob", "Hooli");
    await request(app).post("/api/appointments").set(auth).send({ visitorId: alice, purpose: "Meeting", scheduledAt: "2026-12-10T01:00:00Z" });
    await request(app).post("/api/appointments").set(auth).send({ visitorId: bob, purpose: "Interview", scheduledAt: "2026-12-11T01:00:00Z" });

    const byName = await request(app).get("/api/appointments?search=alice").set(auth);
    expect(byName.status).toBe(200);
    expect(byName.body.meta.total).toBe(1);
    expect(byName.body.data[0].visitorId).toMatchObject({ id: alice, firstname: "Alice" });
    expect(byName.body.data[0].hostId).toMatchObject({ id: adminId, name: "Admin User" });

    const byCompany = await request(app).get("/api/appointments?search=hooli").set(auth);
    expect(byCompany.body.meta.total).toBe(1);
    expect(byCompany.body.data[0].purpose).toBe("Interview");

    const byPurpose = await request(app).get("/api/appointments?search=meet").set(auth);
    expect(byPurpose.body.meta.total).toBe(1);

    const all = await request(app).get("/api/appointments?sortColumn=visitor&sortOrder=asc").set(auth);
    expect(all.body.meta.total).toBe(2);
    expect(all.body.data.map((a: { visitorId: { firstname: string } }) => a.visitorId.firstname)).toEqual(["Alice", "Bob"]);
  });

  it("accepts a host from the body and defaults to the current user", async () => {
    const host = await createUser({ name: "Hannah Host", email: "host@example.com", role: "host" });
    const visitorId = await addVisitor("Carol", "Acme");

    const withHost = await request(app)
      .post("/api/appointments")
      .set(auth)
      .send({ visitorId, hostId: host.id, purpose: "Demo", scheduledAt: "2026-12-12T01:00:00Z" });
    expect(withHost.status).toBe(201);
    expect(withHost.body.data.hostId).toMatchObject({ name: "Hannah Host" });

    const noHost = await request(app).post("/api/appointments").set(auth).send({ visitorId, purpose: "Demo", scheduledAt: "2026-12-12T01:00:00Z" });
    expect(noHost.body.data.hostId).toMatchObject({ name: "Admin User" });
  });

  it("rejects an unknown visitor", async () => {
    const res = await request(app)
      .post("/api/appointments")
      .set(auth)
      .send({ visitorId: "000000000000000000000000", purpose: "x", scheduledAt: "2026-12-12T01:00:00Z" });
    expect(res.status).toBe(400);
  });

  it("PUT only updates whitelisted fields", async () => {
    const visitorId = await addVisitor("Dave", "Acme");
    const created = await request(app).post("/api/appointments").set(auth).send({ visitorId, purpose: "Old", scheduledAt: "2026-12-12T01:00:00Z" });
    const id = created.body.data.id;

    const res = await request(app)
      .put(`/api/appointments/${id}`)
      .set(auth)
      .send({ purpose: "New", status: "approved", createdAt: "2000-01-01", _id: "000000000000000000000000", injected: 1 });
    expect(res.status).toBe(200);
    expect(res.body.data.purpose).toBe("New");
    expect(res.body.data.status).toBe("approved");
    expect(res.body.data.id).toBe(id);
    expect(res.body.data.injected).toBeUndefined();
    expect(new Date(res.body.data.createdAt).getFullYear()).not.toBe(2000);
  });

  it("rejects an invalid status", async () => {
    const visitorId = await addVisitor("Eve", "Acme");
    const created = await request(app).post("/api/appointments").set(auth).send({ visitorId, purpose: "x", scheduledAt: "2026-12-12T01:00:00Z" });
    const res = await request(app).put(`/api/appointments/${created.body.data.id}`).set(auth).send({ status: "teleported" });
    expect(res.status).toBe(400);
  });

  describe("status changes", () => {
    const book = async () => {
      const visitorId = await addVisitor("Fay", "Acme");
      const res = await request(app)
        .post("/api/appointments")
        .set(auth)
        .send({ visitorId, purpose: "Review", scheduledAt: "2026-12-12T02:30:00Z" });
      return res.body.data as { id: string; status: string; scheduledAt: string; createdBy: string; siteId: string };
    };
    const setStatus = (id: string, status: string) =>
      request(app).put(`/api/appointments/${id}`).set(auth).send({ status });

    it("stores who created it, the site, and the exact UTC time", async () => {
      const created = await book();
      expect(created.status).toBe("pending");
      expect(created.createdBy).toBe(adminId);
      expect(created.siteId).toBeTruthy();
      expect(created.scheduledAt).toBe("2026-12-12T02:30:00.000Z");
    });

    it("records who decided and when", async () => {
      const { id } = await book();
      const res = await setStatus(id, "approved");
      expect(res.status).toBe(200);
      expect(res.body.data.decidedBy).toBe(adminId);
      expect(res.body.data.decidedAt).toBeTruthy();
    });

    it("allows approved → cancelled", async () => {
      const { id } = await book();
      await setStatus(id, "approved");
      expect((await setStatus(id, "cancelled")).body.data.status).toBe("cancelled");
    });

    it.each([
      ["pending", "cancelled"],
      ["declined", "approved"],
      ["approved", "pending"],
      ["cancelled", "approved"],
    ])("rejects %s → %s with 409", async (from, to) => {
      const { id } = await book();
      if (from === "declined") await setStatus(id, "declined");
      if (from === "approved" || from === "cancelled") await setStatus(id, "approved");
      if (from === "cancelled") await setStatus(id, "cancelled");

      const res = await setStatus(id, to);
      expect(res.status).toBe(409);
      expect(res.body.errors[0].field).toBe("status");
      const after = await request(app).get(`/api/appointments/${id}`).set(auth);
      expect(after.body.data.status).toBe(from);
    });

    it("does not edit a declined appointment", async () => {
      const { id } = await book();
      await setStatus(id, "declined");
      const res = await request(app).put(`/api/appointments/${id}`).set(auth).send({ purpose: "Try again" });
      expect(res.status).toBe(409);
    });
  });
});
