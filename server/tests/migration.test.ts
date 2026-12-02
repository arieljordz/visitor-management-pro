import { describe, expect, it } from "vitest";
import { Types } from "mongoose";
import Site from "../src/models/Site.model";
import User from "../src/models/User.model";
import Visitor from "../src/models/Visitor.model";
import Appointment from "../src/models/Appointment.model";
import { migrateToSites } from "../src/migrations/sites";

// Documents shaped like production data from before Phase 3, inserted raw (no validation).
const insertLegacyData = async () => {
  await Visitor.createCollection();
  // The old schema's unique email index, which Phase 3 drops.
  await Visitor.collection.createIndex({ email: 1 }, { unique: true, name: "email_1" });

  const hostId = new Types.ObjectId();
  await User.collection.insertOne({ _id: hostId, name: "Old Host", email: "old@example.com", role: "host" });
  const visitorId = new Types.ObjectId();
  await Visitor.collection.insertOne({
    _id: visitorId,
    firstname: "Old",
    lastname: "Visitor",
    email: "visitor@example.com",
    hostId,
  });
  const visitDate = new Date("2026-11-30T00:00:00Z");
  await Appointment.collection.insertOne({ visitorId, hostId, purpose: "Legacy", visitDate, status: "approved" });
  return { hostId, visitDate };
};

describe("migrateToSites", () => {
  it("links legacy data to a new default site and renames visitDate", async () => {
    const { hostId, visitDate } = await insertLegacyData();

    const result = await migrateToSites({ timezone: "Asia/Manila" });
    expect(result).toMatchObject({ siteCreated: true, users: 1, visitors: 1, appointments: 1 });
    expect(result.droppedIndexes).toContain("visitors.email_1");

    const site = await Site.findById(result.siteId);
    expect(site!.timezone).toBe("Asia/Manila");

    const user = await User.collection.findOne({ _id: hostId });
    expect(String(user!.siteId)).toBe(result.siteId);

    const visitor = await Visitor.collection.findOne({});
    expect(String(visitor!.siteId)).toBe(result.siteId);
    expect(visitor!.hostId).toBeUndefined();

    const appointment = await Appointment.collection.findOne({});
    expect(appointment!.scheduledAt).toEqual(visitDate);
    expect(appointment!.visitDate).toBeUndefined();
    expect(String(appointment!.createdBy)).toBe(String(hostId));

    // The migrated documents now pass today's validation.
    await expect(Appointment.findOne().then((a) => a!.validate())).resolves.toBeUndefined();
    await expect(Visitor.findOne().then((v) => v!.validate())).resolves.toBeUndefined();

    // Duplicate visitor emails are allowed now.
    await expect(
      Visitor.create({ firstname: "Dup", lastname: "Visitor", email: "visitor@example.com", siteId: result.siteId }),
    ).resolves.toBeTruthy();
  });

  it("is safe to run twice", async () => {
    await insertLegacyData();
    const first = await migrateToSites();
    const second = await migrateToSites();
    expect(second).toMatchObject({ siteId: first.siteId, siteCreated: false, users: 0, visitors: 0, appointments: 0 });
    expect(second.droppedIndexes).toEqual([]);
    expect(await Site.countDocuments()).toBe(1);
  });
});
