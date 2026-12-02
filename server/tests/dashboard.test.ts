import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import Appointment from "../src/models/Appointment.model";
import Site from "../src/models/Site.model";
import Visitor from "../src/models/Visitor.model";
import { dashboardSummary } from "../src/services/dashboard.service";
import { dayRangeInZone, startOfWeekInZone } from "../src/utils/timezone";
import type { AuthUser } from "../src/types/auth.types";
import { createUser, insertVisit, loginAs, testSite } from "./helpers/factory";

const HOUR = 3600 * 1000;
let siteId: string;
let host: Awaited<ReturnType<typeof loginAs>>;
let otherHostId: string;

const summary = async (as: Record<string, string>) => {
  const res = await request(app).get("/api/dashboard/summary").set(as);
  expect(res.status).toBe(200);
  return res.body.data;
};

beforeEach(async () => {
  siteId = String((await testSite())._id);
  host = await loginAs("host", { name: "Hannah Host" });
  otherHostId = (await createUser({ name: "Otto Other", email: "otto@example.com", role: "host" })).id;
});

/** A mixed day at the site, relative to the real clock (the route has no clock parameter). */
const seedDay = async () => {
  const now = new Date();
  const { start, end } = dayRangeInZone(now, "UTC");
  const weekStart = startOfWeekInZone(now, "UTC");
  const mine = host.user.id;
  const add = (hostId: string, fields: Omit<Parameters<typeof insertVisit>[0], "siteId" | "hostId">) =>
    insertVisit({ siteId, hostId, ...fields });

  await add(mine, { status: "checked_in", checkInAt: now, visitor: { firstname: "Ann" } }); // on site, in today
  await add(mine, { status: "checked_out", checkInAt: start, checkOutAt: now }); // in today
  await add(otherHostId, { status: "checked_in", checkInAt: new Date(start.getTime() - HOUR) }); // left from yesterday
  await add(mine, { status: "expected", expectedAt: new Date(end.getTime() - 60_000), visitor: { firstname: "Bea" } });
  await add(otherHostId, { status: "expected", expectedAt: new Date(end.getTime() - 120_000) });
  await add(mine, { status: "expected", expectedAt: new Date(end.getTime() + HOUR) }); // tomorrow
  await add(mine, { status: "no_show", expectedAt: new Date(weekStart.getTime() + 60_000) }); // this week
  await add(otherHostId, { status: "no_show", expectedAt: new Date(weekStart.getTime() - HOUR) }); // last week

  const visitor = await Visitor.create({ firstname: "Pat", lastname: "Pending", siteId });
  const base = { visitorId: visitor._id, siteId, createdBy: otherHostId, purpose: "Demo", scheduledAt: end };
  await Appointment.create({ ...base, hostId: mine, status: "pending" });
  await Appointment.create({ ...base, hostId: otherHostId, status: "pending" });
  await Appointment.create({ ...base, hostId: mine, status: "approved" });
};

describe("GET /dashboard/summary", () => {
  it("counts the whole site for reception and admins", async () => {
    await seedDay();
    const reception = await loginAs("receptionist");
    const data = await summary(reception.auth);
    expect(data.scope).toBe("site");
    expect(data.timezone).toBe("UTC");
    expect(data.counts).toEqual({
      onSiteNow: 2,
      expectedToday: 2,
      checkedInToday: 2,
      noShowsThisWeek: 1,
      pendingApprovals: 2,
    });
    expect(data.expectedToday).toHaveLength(2);
    // Soonest first, with who and for whom; no QR token leaves the server.
    expect(data.expectedToday[0].hostId.name).toBe("Otto Other");
    expect(data.expectedToday[1].visitorId.firstname).toBe("Bea");
    expect(data.expectedToday[0].qrToken).toBeUndefined();
    // Most recent arrival first.
    expect(data.recentCheckIns).toHaveLength(3);
    expect(data.recentCheckIns[0].visitorId.firstname).toBe("Ann");

    const admin = await loginAs("admin", { email: "boss@example.com" });
    expect((await summary(admin.auth)).counts).toEqual(data.counts);
  });

  it("limits a host to their own visitors", async () => {
    await seedDay();
    const data = await summary(host.auth);
    expect(data.scope).toBe("host");
    expect(data.counts).toEqual({
      onSiteNow: 1,
      expectedToday: 1,
      checkedInToday: 2,
      noShowsThisWeek: 1,
      pendingApprovals: 1,
    });
    expect(data.expectedToday.map((v: { visitorId: { firstname: string } }) => v.visitorId.firstname)).toEqual(["Bea"]);
    expect(data.recentCheckIns).toHaveLength(2);
  });

  it("leaves out other sites", async () => {
    const other = await Site.create({ name: "Elsewhere", timezone: "UTC" });
    await insertVisit({ siteId: other._id, hostId: otherHostId, status: "checked_in", checkInAt: new Date() });
    const data = await summary((await loginAs("receptionist")).auth);
    expect(data.counts.onSiteNow).toBe(0);
    expect(data.recentCheckIns).toHaveLength(0);
  });

  it("needs a sign-in", async () => {
    expect((await request(app).get("/api/dashboard/summary")).status).toBe(401);
  });
});

describe("dashboardSummary", () => {
  it("uses the site's day and week", async () => {
    await Site.updateOne({ _id: siteId }, { timezone: "Asia/Manila" });
    const viewer: AuthUser = { id: host.user.id, role: "receptionist", name: "R", email: "r@example.com", siteId };
    // Monday Nov 30, 01:00 in Manila is still Sunday in UTC.
    const now = new Date("2026-11-29T17:00:00Z");
    await insertVisit({ siteId, hostId: otherHostId, status: "checked_in", checkInAt: new Date("2026-11-29T16:30:00Z") });
    await insertVisit({ siteId, hostId: otherHostId, status: "no_show", expectedAt: new Date("2026-11-29T15:00:00Z") });
    const data = await dashboardSummary(viewer, now);
    expect(data.counts.checkedInToday).toBe(1); // 00:30 Monday, Manila
    expect(data.counts.noShowsThisWeek).toBe(0); // 23:00 Sunday, Manila: last week
  });
});
