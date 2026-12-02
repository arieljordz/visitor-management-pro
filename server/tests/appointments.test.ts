import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/app";
import { createUser, loginAs, loginAsAdmin, useMemoryEmail, type MemoryEmailProvider } from "./helpers/factory";
import Visit from "../src/models/Visit.model";
import { setEmailProvider } from "../src/services/email";
import { transitionVisit } from "../src/services/visit.service";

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


  it("PUT only updates whitelisted fields; status is not one of them", async () => {
    const visitorId = await addVisitor("Dave", "Acme");
    const host = await createUser({ name: "Hannah Host", email: "host@example.com", role: "host" });
    const created = await request(app)
      .post("/api/appointments")
      .set(auth)
      .send({ visitorId, hostId: host.id, purpose: "Old", scheduledAt: "2026-12-12T01:00:00Z" });
    const id = created.body.data.id;

    const res = await request(app)
      .put(`/api/appointments/${id}`)
      .set(auth)
      .send({ purpose: "New", status: "approved", createdAt: "2000-01-01", _id: "000000000000000000000000", injected: 1 });
    expect(res.status).toBe(200);
    expect(res.body.data.purpose).toBe("New");
    expect(res.body.data.status).toBe("pending");
    expect(res.body.data.id).toBe(id);
    expect(res.body.data.injected).toBeUndefined();
    expect(new Date(res.body.data.createdAt).getFullYear()).not.toBe(2000);
  });

  it("filters the list by status and host", async () => {
    const host = await createUser({ name: "Hannah Host", email: "host@example.com", role: "host" });
    const visitorId = await addVisitor("Gail", "Acme");
    const at = "2026-12-12T01:00:00Z";
    await request(app).post("/api/appointments").set(auth).send({ visitorId, purpose: "Mine", scheduledAt: at });
    await request(app).post("/api/appointments").set(auth).send({ visitorId, hostId: host.id, purpose: "Theirs", scheduledAt: at });

    const pending = await request(app).get("/api/appointments?status=pending").set(auth);
    expect(pending.body.data.map((a: { purpose: string }) => a.purpose)).toEqual(["Theirs"]);
    const mine = await request(app).get(`/api/appointments?hostId=${adminId}`).set(auth);
    expect(mine.body.data.map((a: { purpose: string }) => a.purpose)).toEqual(["Mine"]);
    expect((await request(app).get("/api/appointments?status=teleported").set(auth)).status).toBe(400);
  });

  describe("booking", () => {
    let email: MemoryEmailProvider;
    beforeEach(() => {
      email = useMemoryEmail();
    });

    it("approves your own booking at once, creates the expected visit and emails the visitor a QR", async () => {
      const visitorId = await addVisitor("Fay", "Acme");
      const res = await request(app)
        .post("/api/appointments")
        .set(auth)
        .send({ visitorId, purpose: "Review", scheduledAt: "2026-12-12T02:30:00Z" });
      expect(res.status).toBe(201);
      const appt = res.body.data;
      expect(appt).toMatchObject({ status: "approved", createdBy: adminId, decidedBy: adminId });
      expect(appt.scheduledAt).toBe("2026-12-12T02:30:00.000Z");

      const visit = await Visit.findOne({ appointmentId: appt.id });
      expect(visit).toMatchObject({ status: "expected", type: "pre_registered", purpose: "Review" });
      expect(visit!.expectedAt!.toISOString()).toBe("2026-12-12T02:30:00.000Z");

      await vi.waitFor(() => expect(email.sent).toHaveLength(1));
      const msg = email.last();
      expect(msg.to).toBe("fay@example.com");
      expect(msg.subject).toMatch(/visit/i);
      // Shown in the site's time zone (the test site defaults to UTC).
      expect(msg.text).toContain("Dec 12, 2026");
      expect(msg.html).toContain("cid:visit-qr");
      expect(msg.attachments?.[0]).toMatchObject({ filename: "check-in-qr.png", contentType: "image/png", contentId: "visit-qr" });
      // A real PNG, encoding the token rather than any personal data.
      expect(msg.attachments![0].content.subarray(1, 4).toString()).toBe("PNG");
      expect(msg.text).not.toContain(visit!.qrToken);
    });

    it("leaves a booking for another host pending and emails that host", async () => {
      const host = await createUser({ name: "Hannah Host", email: "host@example.com", role: "host" });
      const visitorId = await addVisitor("Gus", "Acme");
      const res = await request(app)
        .post("/api/appointments")
        .set(auth)
        .send({ visitorId, hostId: host.id, purpose: "Demo", scheduledAt: "2026-12-12T01:00:00Z" });
      expect(res.body.data.status).toBe("pending");
      expect(await Visit.countDocuments()).toBe(0);

      await vi.waitFor(() => expect(email.sent).toHaveLength(1));
      expect(email.last().to).toBe("host@example.com");
      expect(email.last().text).toContain("/appointments?view=requests");
      expect(email.last().text).toContain("Gus");
    });

    it("books with a new visitor entered inline, reusing a match by email", async () => {
      const existing = await addVisitor("Hal", "Acme");
      const inline = (visitor: Record<string, string>) =>
        request(app).post("/api/appointments").set(auth).send({ visitor, purpose: "Chat", scheduledAt: "2026-12-12T01:00:00Z" });

      const reused = await inline({ firstname: "Hal", lastname: "Tester", email: "HAL@example.com" });
      expect(reused.status).toBe(201);
      expect(reused.body.data.visitorId.id).toBe(existing);

      const fresh = await inline({ firstname: "Ivy", lastname: "New" });
      expect(fresh.status).toBe(201);
      expect(fresh.body.data.visitorId).toMatchObject({ firstname: "Ivy", lastname: "New" });
      // No email address, so no invitation for Ivy.
      await vi.waitFor(() => expect(email.sent).toHaveLength(1));
    });

    it("needs exactly one of visitorId and visitor", async () => {
      const visitorId = await addVisitor("Jo", "Acme");
      const base = { purpose: "x", scheduledAt: "2026-12-12T01:00:00Z" };
      const neither = await request(app).post("/api/appointments").set(auth).send(base);
      expect(neither.status).toBe(400);
      expect(neither.body.errors[0].field).toBe("body.visitorId");
      const both = await request(app)
        .post("/api/appointments")
        .set(auth)
        .send({ ...base, visitorId, visitor: { firstname: "A", lastname: "B" } });
      expect(both.status).toBe(400);
    });

    it("still books when the email provider fails", async () => {
      setEmailProvider({ name: "broken", send: () => Promise.reject(new Error("smtp down")) });
      const visitorId = await addVisitor("Kim", "Acme");
      const res = await request(app).post("/api/appointments").set(auth).send({ visitorId, purpose: "x", scheduledAt: "2026-12-12T01:00:00Z" });
      expect(res.status).toBe(201);
      expect(res.body.data.status).toBe("approved");
    });
  });

  describe("decisions", () => {
    let email: MemoryEmailProvider;
    let host: Awaited<ReturnType<typeof loginAs>>;
    beforeEach(async () => {
      email = useMemoryEmail();
      host = await loginAs("host", { name: "Hannah Host" });
    });

    /** Reception books for the host, so it starts pending. */
    const request_ = async (by = auth) => {
      const visitorId = await addVisitor("Lou", "Acme");
      const res = await request(app)
        .post("/api/appointments")
        .set(by)
        .send({ visitorId, hostId: host.user.id, purpose: "Review", scheduledAt: "2026-12-12T02:30:00Z" });
      await vi.waitFor(() => expect(email.sent.length).toBeGreaterThan(0));
      email.sent = [];
      return res.body.data.id as string;
    };
    const act = (id: string, action: string, as = host.auth, body?: object) =>
      request(app).post(`/api/appointments/${id}/${action}`).set(as).send(body ?? {});

    it("the host approves: decided by them, visit created, visitor invited", async () => {
      const id = await request_();
      const res = await act(id, "approve");
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: "approved", decidedBy: host.user.id });
      expect(await Visit.countDocuments({ appointmentId: id, status: "expected" })).toBe(1);
      await vi.waitFor(() => expect(email.sent).toHaveLength(1));
      expect(email.last().to).toBe("lou@example.com");
    });

    it("the host declines with a reason; whoever booked it is told", async () => {
      const receptionist = await loginAs("receptionist", { name: "Rita Reception" });
      const id = await request_(receptionist.auth);
      const res = await act(id, "decline", host.auth, { reason: "Out of office" });
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ status: "declined", declineReason: "Out of office" });
      expect(await Visit.countDocuments()).toBe(0);
      await vi.waitFor(() => expect(email.sent).toHaveLength(1));
      expect(email.last().to).toBe(receptionist.user.email);
      expect(email.last().text).toContain("Out of office");
    });

    it("declining without a reason works too", async () => {
      const id = await request_();
      const res = await request(app).post(`/api/appointments/${id}/decline`).set(host.auth);
      expect(res.status).toBe(200);
      expect(res.body.data.declineReason).toBeUndefined();
    });

    it("an admin can decide; a receptionist cannot", async () => {
      const receptionist = await loginAs("receptionist");
      const id = await request_();
      expect((await act(id, "approve", receptionist.auth)).status).toBe(403);
      expect((await act(id, "decline", receptionist.auth)).status).toBe(403);
      expect((await act(id, "approve", auth)).status).toBe(200);
      expect((await act(id, "cancel", receptionist.auth)).status).toBe(403);
    });

    it("another host gets 404", async () => {
      const other = await loginAs("host");
      const id = await request_();
      expect((await act(id, "approve", other.auth)).status).toBe(404);
      expect((await act(id, "decline", other.auth)).status).toBe(404);
    });

    it("cancel also cancels the expected visit", async () => {
      const id = await request_();
      await act(id, "approve");
      const res = await act(id, "cancel");
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe("cancelled");
      expect((await Visit.findOne({ appointmentId: id }))!.status).toBe("cancelled");
    });

    it("cannot cancel once the visitor has checked in", async () => {
      const id = await request_();
      await act(id, "approve");
      const visit = await Visit.findOne({ appointmentId: id });
      await transitionVisit(String(visit!._id), "checked_in");
      const res = await act(id, "cancel");
      expect(res.status).toBe(409);
      expect((await request(app).get(`/api/appointments/${id}`).set(auth)).body.data.status).toBe("approved");
      // Nor delete it, which would orphan the visit record.
      expect((await request(app).delete(`/api/appointments/${id}`).set(auth)).status).toBe(409);
    });

    it("delete removes an untouched visit with the appointment", async () => {
      const id = await request_();
      await act(id, "approve");
      expect((await request(app).delete(`/api/appointments/${id}`).set(auth)).status).toBe(200);
      expect(await Visit.countDocuments()).toBe(0);
    });

    it.each([
      ["pending", "cancel"],
      ["declined", "approve"],
      ["approved", "approve"],
      ["cancelled", "approve"],
      ["approved", "decline"],
    ])("from %s, %s is refused with 409", async (from, action) => {
      const id = await request_();
      if (from === "declined") await act(id, "decline");
      if (from === "approved" || from === "cancelled") await act(id, "approve");
      if (from === "cancelled") await act(id, "cancel");

      const res = await act(id, action);
      expect(res.status).toBe(409);
      expect(res.body.errors[0].field).toBe("status");
      expect((await request(app).get(`/api/appointments/${id}`).set(auth)).body.data.status).toBe(from);
    });

    it("only one of two simultaneous approvals wins", async () => {
      const id = await request_();
      const results = await Promise.all([act(id, "approve"), act(id, "approve", auth)]);
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await Visit.countDocuments({ appointmentId: id })).toBe(1);
    });

    it("does not edit a declined appointment", async () => {
      const id = await request_();
      await act(id, "decline");
      const res = await request(app).put(`/api/appointments/${id}`).set(auth).send({ purpose: "Try again" });
      expect(res.status).toBe(409);
    });

    it("editing an approved appointment keeps its visit in step and re-sends the invitation", async () => {
      const id = await request_();
      await act(id, "approve");
      await vi.waitFor(() => expect(email.sent).toHaveLength(1));

      const purposeOnly = await request(app).put(`/api/appointments/${id}`).set(host.auth).send({ purpose: "Kickoff" });
      expect(purposeOnly.status).toBe(200);
      expect((await Visit.findOne({ appointmentId: id }))!.purpose).toBe("Kickoff");

      const moved = await request(app).put(`/api/appointments/${id}`).set(host.auth).send({ scheduledAt: "2026-12-13T03:00:00Z" });
      expect(moved.status).toBe(200);
      expect((await Visit.findOne({ appointmentId: id }))!.expectedAt!.toISOString()).toBe("2026-12-13T03:00:00.000Z");
      await vi.waitFor(() => expect(email.sent).toHaveLength(2));
      expect(email.last().text).toContain("Dec 13, 2026");
    });

    it("an approved appointment cannot change host", async () => {
      const other = await createUser({ name: "Other Host", email: "other@example.com", role: "host" });
      const id = await request_();
      await act(id, "approve");
      const res = await request(app).put(`/api/appointments/${id}`).set(auth).send({ hostId: other.id });
      expect(res.status).toBe(409);
      expect(res.body.errors[0].field).toBe("hostId");
    });
  });

  it("a host books for themselves with an inline visitor, approved at once", async () => {
    const host = await loginAs("host");
    const res = await request(app)
      .post("/api/appointments")
      .set(host.auth)
      .send({ visitor: { firstname: "Max", lastname: "Mustermann", email: "max@example.com" }, purpose: "Lunch", scheduledAt: "2026-12-12T04:00:00Z" });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: "approved", hostId: { id: host.user.id } });
    expect(await Visit.countDocuments({ appointmentId: res.body.data.id })).toBe(1);
  });
});
