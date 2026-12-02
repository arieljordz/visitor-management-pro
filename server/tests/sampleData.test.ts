import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import Appointment from "../src/models/Appointment.model";
import Site from "../src/models/Site.model";
import User from "../src/models/User.model";
import Visit from "../src/models/Visit.model";
import Visitor from "../src/models/Visitor.model";
import { runNightly } from "../src/jobs/nightly";
import { addSampleData, removeSampleData } from "../src/services/sampleData.service";
import { insertVisit, loginAs, testSite } from "./helpers/factory";

let admin: Awaited<ReturnType<typeof loginAs>>;
let siteId: string;

beforeEach(async () => {
  const site = await testSite();
  await Site.updateOne({ _id: site._id }, { timezone: "Asia/Manila" });
  siteId = String(site._id);
  admin = await loginAs("admin", { name: "Real Admin" });
});

describe("addSampleData", () => {
  it("fills the dashboard and history without any usable sample login", async () => {
    // 14:00 in Manila.
    const result = await addSampleData(new Date("2026-12-03T06:00:00Z"));
    expect(result).toMatchObject({ siteName: expect.any(String), timezone: "Asia/Manila", hosts: 2, visitors: 10 });
    expect(result.visits).toBeGreaterThan(15);

    const hosts = await User.find({ role: "host" }).select("+password");
    expect(hosts).toHaveLength(2);
    expect(hosts.every((h) => !h.password && h.email.endsWith("@sample.invalid"))).toBe(true);
    expect(await Visit.countDocuments({ status: "checked_in" })).toBe(2);
    expect(await Visit.countDocuments({ autoCheckedOut: true })).toBe(1);
    expect(await Appointment.countDocuments({ status: "pending" })).toBe(2);
    // Nobody checked in after "now".
    expect(await Visit.countDocuments({ checkInAt: { $gt: new Date("2026-12-03T06:00:00Z") } })).toBe(0);
    // The end-of-day job finds nothing left over from earlier days.
    expect(await runNightly(new Date("2026-12-03T06:00:00Z"))).toMatchObject({ autoCheckedOut: 0, noShows: 0 });
  });

  it("refuses to add it twice", async () => {
    await addSampleData();
    await expect(addSampleData()).rejects.toMatchObject({ statusCode: 409 });
  });

  it("works early in the morning: today's arrivals stay inside today", async () => {
    // 03:30 on Dec 3 in Manila.
    await addSampleData(new Date("2026-12-02T19:30:00Z"));
    const today = { $gte: new Date("2026-12-02T16:00:00Z"), $lt: new Date("2026-12-03T16:00:00Z") };
    expect(await Visit.countDocuments({ checkInAt: today })).toBe(3);
    expect(await Visit.countDocuments({ status: "expected", expectedAt: today })).toBe(3);
  });
});

describe("removeSampleData", () => {
  it("deletes only the sample data", async () => {
    const realVisitor = await insertVisit({
      siteId,
      hostId: admin.user.id,
      status: "expected",
      expectedAt: new Date(),
      visitor: { firstname: "Real", email: "real@example.com" },
    });
    await addSampleData();
    const removed = await removeSampleData();
    expect(removed).toMatchObject({ hosts: 2, visitors: 10 });

    expect(await User.countDocuments()).toBe(1);
    expect(await Visitor.countDocuments()).toBe(1);
    expect(await Appointment.countDocuments()).toBe(0);
    expect(await Visit.find().select("_id")).toEqual([expect.objectContaining({ _id: realVisitor._id })]);
    // The real admin still works.
    expect((await request(app).get("/api/dashboard/summary").set(admin.auth)).status).toBe(200);
  });
});
