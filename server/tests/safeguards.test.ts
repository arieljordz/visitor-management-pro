// Rules that protect the visit record: one open visit per person, the right day only,
// no past bookings, all-or-nothing approvals, and history that outlives a delete.
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/app";
import Appointment from "../src/models/Appointment.model";
import Site from "../src/models/Site.model";
import Visit from "../src/models/Visit.model";
import Visitor from "../src/models/Visitor.model";
import { createVisit } from "../src/services/visit.service";
import { dayRangeInZone } from "../src/utils/timezone";
import { loginAs, testSite, useMemoryEmail, type MemoryEmailProvider } from "./helpers/factory";

const DAY = 24 * 3600 * 1000;
const FUTURE = "2099-12-12T02:30:00Z";

let siteId: string;
let admin: Awaited<ReturnType<typeof loginAs>>;
let host: Awaited<ReturnType<typeof loginAs>>;
let visitorId: string;
let email: MemoryEmailProvider;

beforeEach(async () => {
  email = useMemoryEmail();
  siteId = String((await testSite())._id);
  admin = await loginAs("admin");
  host = await loginAs("host", { name: "Hannah Host" });
  visitorId = (await Visitor.create({ firstname: "Vera", lastname: "Visitor", email: "vera@example.com", siteId })).id;
});
afterEach(() => vi.restoreAllMocks());

const post = (path: string, body: object = {}, as = admin.auth) => request(app).post(`/api${path}`).set(as).send(body);
const expected = (expectedAt = new Date()) =>
  createVisit({ visitorId, hostId: host.user.id, siteId, purpose: "Meeting", type: "pre_registered", expectedAt });
const walkIn = () => post("/visits/walk-in", { visitorId, hostId: host.user.id, purpose: "Drop-in" });
const pending = (scheduledAt: Date | string = FUTURE) =>
  Appointment.create({ visitorId, hostId: host.user.id, createdBy: admin.user.id, siteId, purpose: "Demo", scheduledAt });

describe("one open visit per visitor", () => {
  it("refuses a second check-in through another appointment, until they are checked out", async () => {
    const [first, second] = [await expected(), await expected()];
    expect((await post(`/visits/${first.id}/check-in`)).status).toBe(200);
    const res = await post(`/visits/${second.id}/check-in`);
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/already checked in/);
    expect((await Visit.findById(second.id))!.status).toBe("expected");

    await post(`/visits/${first.id}/check-out`);
    expect((await post(`/visits/${second.id}/check-in`)).status).toBe(200);
  });

  it("holds when both arrive at the same moment", async () => {
    const visit = await expected();
    const results = await Promise.all([post(`/visits/${visit.id}/check-in`), walkIn(), walkIn()]);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    expect(await Visit.countDocuments({ status: "checked_in" })).toBe(1);
  });
});

describe("check-in day", () => {
  it.each([["tomorrow", DAY], ["yesterday", -DAY]])("refuses a visit expected %s and says when it is", async (_d, offset) => {
    const visit = await expected(new Date(Date.now() + offset));
    const res = await post(`/visits/${visit.id}/check-in`);
    expect(res.status).toBe(409);
    expect(res.body.errors[0].field).toBe("expectedAt");
    expect(res.body.message).toMatch(/expected on .*\d{4}/);
    expect((await Visit.findById(visit.id))!.status).toBe("expected");
  });

  it("goes by the site's calendar day", async () => {
    const timezone = "Pacific/Kiritimati"; // UTC+14
    await Site.updateOne({ _id: siteId }, { timezone });
    const { start, end } = dayRangeInZone(new Date(), timezone);
    const outside = await expected(end);
    const inside = await expected(start);
    expect((await post(`/visits/${outside.id}/check-in`)).status).toBe(409);
    expect((await post(`/visits/${inside.id}/check-in`)).status).toBe(200);
  });
});

describe("past dates", () => {
  const book = (scheduledAt: Date) => post("/appointments", { visitorId, purpose: "Demo", scheduledAt });

  it("refuses booking an earlier day but allows earlier today", async () => {
    const { start } = dayRangeInZone(new Date(), "UTC");
    const res = await book(new Date(start.getTime() - 1));
    expect(res.status).toBe(400);
    expect(res.body.errors[0].field).toBe("scheduledAt");
    expect(await Appointment.countDocuments()).toBe(0);
    expect((await book(start)).status).toBe(201);
  });

  it("refuses moving to a past day, but an overdue request can still be corrected or declined", async () => {
    const overdue = await pending(new Date(Date.now() - 3 * DAY));
    const put = (body: object) => request(app).put(`/api/appointments/${overdue.id}`).set(admin.auth).send(body);
    expect((await put({ scheduledAt: new Date(Date.now() - 2 * DAY) })).status).toBe(400);
    expect((await put({ purpose: "Corrected" })).status).toBe(200);
    expect((await post(`/appointments/${overdue.id}/decline`)).status).toBe(200);
  });

  it("refuses approving an overdue request and leaves it pending", async () => {
    const overdue = await pending(new Date(Date.now() - 3 * DAY));
    const res = await post(`/appointments/${overdue.id}/approve`, {}, host.auth);
    expect(res.status).toBe(409);
    expect((await Appointment.findById(overdue.id))!.status).toBe("pending");
    expect(await Visit.countDocuments()).toBe(0);
  });
});

describe("all or nothing", () => {
  const failVisitWrites = () => vi.spyOn(Visit, "create").mockRejectedValue(new Error("write failed"));

  it("an approval whose visit cannot be created stays pending and sends nothing", async () => {
    const appointment = await pending();
    failVisitWrites();
    expect((await post(`/appointments/${appointment.id}/approve`)).status).toBe(500);
    expect((await Appointment.findById(appointment.id))!.status).toBe("pending");
    expect(email.sent).toHaveLength(0);

    vi.restoreAllMocks();
    expect((await post(`/appointments/${appointment.id}/approve`)).status).toBe(200);
  });

  it("a self-booking whose visit cannot be created leaves no appointment", async () => {
    failVisitWrites();
    expect((await post("/appointments", { visitorId, purpose: "Demo", scheduledAt: FUTURE })).status).toBe(500);
    expect(await Appointment.countDocuments()).toBe(0);
  });

  it("a cancellation whose visit cannot be updated leaves both unchanged", async () => {
    const appointment = await pending();
    await post(`/appointments/${appointment.id}/approve`);
    vi.spyOn(Visit, "findOneAndUpdate").mockImplementation((() => Promise.reject(new Error("write failed"))) as never);
    expect((await post(`/appointments/${appointment.id}/cancel`)).status).toBe(500);
    expect((await Appointment.findById(appointment.id))!.status).toBe("approved");
    expect((await Visit.findOne({ appointmentId: appointment.id }))!.status).toBe("expected");
  });
});

describe("cancellation email", () => {
  it("tells the visitor their visit is off", async () => {
    const appointment = await pending();
    await post(`/appointments/${appointment.id}/approve`);
    await vi.waitFor(() => expect(email.sent).toHaveLength(1));
    await post(`/appointments/${appointment.id}/cancel`);
    await vi.waitFor(() => expect(email.sent).toHaveLength(2));
    expect(email.last()).toMatchObject({ to: "vera@example.com", subject: expect.stringMatching(/^Cancelled/) });
    expect(email.last().text).toContain("Dec 12, 2099");
  });
});

describe("deleting a visitor", () => {
  it("is refused while they have an appointment or a visit", async () => {
    const remove = () => request(app).delete(`/api/visitors/${visitorId}`).set(admin.auth);
    const appointment = await pending();
    expect((await remove()).status).toBe(409);
    await appointment.deleteOne();
    const visit = await expected();
    expect((await remove()).status).toBe(409);
    await visit.deleteOne();
    expect((await remove()).status).toBe(200);
  });
});

describe("deactivating a host", () => {
  it("is allowed and reports what they still have open", async () => {
    await expected(new Date(Date.now() + DAY));
    await expected(new Date(Date.now() + 2 * DAY));
    await pending();
    const set = (isActive: boolean) =>
      request(app).patch(`/api/users/${host.user.id}/status`).set(admin.auth).send({ isActive });
    const off = await set(false);
    expect(off.status).toBe(200);
    expect(off.body.meta).toEqual({ upcomingVisits: 2, pendingRequests: 1 });
    expect((await set(true)).body.meta).toBeUndefined();
  });
});
