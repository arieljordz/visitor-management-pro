import { beforeEach, describe, expect, it } from "vitest";
import Visit from "../src/models/Visit.model";
import Visitor from "../src/models/Visitor.model";
import Site from "../src/models/Site.model";
import { createVisit, generateQrToken, transitionVisit } from "../src/services/visit.service";
import { createUser, testSite } from "./helpers/factory";

let siteId: string;
let hostId: string;
let receptionistId: string;
let visitorId: string;

beforeEach(async () => {
  siteId = String((await testSite())._id);
  hostId = String((await createUser({ email: "host@example.com", role: "host" }))._id);
  receptionistId = String((await createUser({ email: "desk@example.com", role: "receptionist" }))._id);
  visitorId = String((await Visitor.create({ firstname: "Vera", lastname: "Visitor", siteId }))._id);
});

const expectedVisit = () =>
  createVisit({ visitorId, hostId, siteId, purpose: "Meeting", type: "pre_registered", expectedAt: new Date() });

describe("visits", () => {
  it("generates long, URL-safe, distinct QR tokens", () => {
    const tokens = new Set(Array.from({ length: 200 }, generateQrToken));
    expect(tokens.size).toBe(200);
    for (const t of tokens) expect(t).toMatch(/^[A-Za-z0-9_-]{24}$/);
  });

  it("creates a pre-registered visit as expected, with a QR token", async () => {
    const visit = await expectedVisit();
    expect(visit.status).toBe("expected");
    expect(visit.checkInAt).toBeNull();
    expect(visit.qrToken).toHaveLength(24);
  });

  it("creates a walk-in already checked in by the receptionist", async () => {
    const visit = await createVisit({
      visitorId,
      hostId,
      siteId,
      purpose: "Delivery",
      type: "walk_in",
      actorId: receptionistId,
    });
    expect(visit.status).toBe("checked_in");
    expect(visit.checkInAt).toBeInstanceOf(Date);
    expect(String(visit.checkedInBy)).toBe(receptionistId);
  });

  it("refuses a walk-in without the user checking them in", async () => {
    await expect(createVisit({ visitorId, hostId, siteId, purpose: "x", type: "walk_in" })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it("checks in and out, stamping time and actor", async () => {
    const visit = await expectedVisit();
    const inside = await transitionVisit(visit.id, "checked_in", { actorId: receptionistId, siteId });
    expect(inside.status).toBe("checked_in");
    expect(String(inside.checkedInBy)).toBe(receptionistId);

    const out = await transitionVisit(visit.id, "checked_out", { actorId: receptionistId });
    expect(out.status).toBe("checked_out");
    expect(out.checkOutAt!.getTime()).toBeGreaterThanOrEqual(inside.checkInAt!.getTime());
    expect(out.autoCheckedOut).toBe(false);
  });

  it("marks an automatic check-out", async () => {
    const visit = await expectedVisit();
    await transitionVisit(visit.id, "checked_in", { actorId: receptionistId });
    const out = await transitionVisit(visit.id, "checked_out", { auto: true });
    expect(out.autoCheckedOut).toBe(true);
    expect(out.checkedOutBy).toBeNull();
  });

  it.each([
    ["expected", "checked_out"],
    ["checked_out", "checked_in"],
    ["no_show", "checked_in"],
    ["cancelled", "expected"],
  ] as const)("rejects %s → %s with 409 and leaves the visit unchanged", async (from, to) => {
    const visit = await expectedVisit();
    await Visit.updateOne({ _id: visit._id }, { status: from });
    await expect(transitionVisit(visit.id, to)).rejects.toMatchObject({ statusCode: 409 });
    expect((await Visit.findById(visit._id))!.status).toBe(from);
  });

  it("only one of two simultaneous check-ins wins", async () => {
    const visit = await expectedVisit();
    const results = await Promise.allSettled([
      transitionVisit(visit.id, "checked_in", { actorId: receptionistId }),
      transitionVisit(visit.id, "checked_in", { actorId: hostId }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({ reason: { statusCode: 409 } });
  });

  it("does not find a visit from another site", async () => {
    const visit = await expectedVisit();
    const other = await Site.create({ name: "Branch", timezone: "UTC" });
    await expect(transitionVisit(visit.id, "checked_in", { siteId: String(other._id) })).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
