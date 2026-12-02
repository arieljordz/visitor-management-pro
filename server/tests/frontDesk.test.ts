import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import app from "../src/app";
import Visit from "../src/models/Visit.model";
import Visitor from "../src/models/Visitor.model";
import Site from "../src/models/Site.model";
import { createVisit } from "../src/services/visit.service";
import { setEmailProvider } from "../src/services/email";
import { dayRangeInZone } from "../src/utils/timezone";
import { createUser, loginAs, testSite, useMemoryEmail, type MemoryEmailProvider } from "./helpers/factory";

let reception: Awaited<ReturnType<typeof loginAs>>;
let hostId: string;
let siteId: string;
let email: MemoryEmailProvider;

const DAY = 24 * 3600 * 1000;

const addVisitor = async (firstname: string, extra: Record<string, string> = {}) =>
  Visitor.create({ firstname, lastname: "Tester", email: `${firstname.toLowerCase()}@example.com`, siteId, ...extra });

const expect_ = async (firstname: string, expectedAt = new Date(), extra: Record<string, string> = {}) => {
  const visitor = await addVisitor(firstname, extra);
  return createVisit({ visitorId: visitor.id, hostId, siteId, purpose: "Meeting", type: "pre_registered", expectedAt });
};

const lookup = (q: string, as = reception.auth) => request(app).post("/api/visits/lookup").set(as).send({ q });
const post = (path: string, body?: object, as = reception.auth) => request(app).post(`/api/visits${path}`).set(as).send(body ?? {});

beforeEach(async () => {
  email = useMemoryEmail();
  siteId = String((await testSite())._id);
  reception = await loginAs("receptionist", { name: "Rita Reception" });
  hostId = (await createUser({ name: "Hannah Host", email: "hannah@example.com", role: "host" })).id;
});

describe("lookup", () => {
  it("finds a visit by its exact QR token, whatever its status", async () => {
    const visit = await expect_("Alice");
    const res = await lookup(visit.qrToken);
    expect(res.status).toBe(200);
    expect(res.body.data.match).toBe("token");
    expect(res.body.data.visits).toHaveLength(1);
    expect(res.body.data.visits[0]).toMatchObject({
      id: visit.id,
      status: "expected",
      visitorId: { firstname: "Alice" },
      hostId: { name: "Hannah Host" },
    });

    // Scanning the badge again later finds the checked-in visit (to offer check-out).
    await post(`/${visit.id}/check-in`);
    expect((await lookup(visit.qrToken)).body.data.visits[0].status).toBe("checked_in");
  });

  it("searches today's expected visits and who is on site by name, email or company", async () => {
    await expect_("Bella", new Date(), { company: "Initech" });
    await expect_("Bella", new Date(Date.now() - 2 * DAY)); // another Bella, expected two days ago
    const res = await lookup("bella");
    expect(res.body.data.match).toBe("search");
    expect(res.body.data.visits).toHaveLength(1);
    expect(res.body.data.visits[0].visitorId.company).toBe("Initech");
    // The other Bella has no visit today: offered as a visitor, for a walk-in.
    expect(res.body.data.visitors).toHaveLength(1);

    expect((await lookup("INITECH")).body.data.visits).toHaveLength(1);
    expect((await lookup("bella@example")).body.data.visits).toHaveLength(1);
  });

  it("leaves out tomorrow's visits and other sites", async () => {
    await expect_("Cora", new Date(Date.now() + 2 * DAY));
    const otherSite = await Site.create({ name: "Elsewhere", timezone: "UTC" });
    await Visitor.create({ firstname: "Cora", lastname: "Elsewhere", siteId: otherSite._id });
    const res = await lookup("cora");
    expect(res.body.data.visits).toHaveLength(0);
    expect(res.body.data.visitors.map((v: { lastname: string }) => v.lastname)).toEqual(["Tester"]);
  });

  it("uses the site's day, not the server's", async () => {
    await Site.updateOne({ _id: siteId }, { timezone: "Pacific/Kiritimati" }); // UTC+14
    const { start, end } = dayRangeInZone(new Date(), "Pacific/Kiritimati");
    await expect_("Dina", new Date(start.getTime() + 60_000));
    await expect_("Dina", new Date(end.getTime() + 60_000));
    expect((await lookup("dina")).body.data.visits).toHaveLength(1);
  });

  it("needs a query and keeps it out of the URL", async () => {
    expect((await lookup("  ")).status).toBe(400);
    expect((await request(app).get("/api/visits/lookup?q=x").set(reception.auth)).status).not.toBe(200);
  });
});

describe("check-in and check-out", () => {
  it("checks in, stamps who and when, and emails the host", async () => {
    const visit = await expect_("Eve", new Date(), { company: "Acme" });
    const res = await post(`/${visit.id}/check-in`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "checked_in", checkedInBy: reception.user.id });
    expect(res.body.data.checkInAt).toBeTruthy();

    await vi.waitFor(() => expect(email.sent).toHaveLength(1));
    expect(email.last().to).toBe("hannah@example.com");
    expect(email.last().subject).toBe("Eve Tester has arrived");
    expect(email.last().text).toContain("Acme");
  });

  it("checks out, and the visitor leaves the on-site list", async () => {
    const visit = await expect_("Fay");
    await post(`/${visit.id}/check-in`);
    let list = await request(app).get("/api/visits/on-site").set(reception.auth);
    expect(list.body.data.map((v: { id: string }) => v.id)).toEqual([visit.id]);

    const res = await post(`/${visit.id}/check-out`);
    expect(res.body.data).toMatchObject({ status: "checked_out", checkedOutBy: reception.user.id, autoCheckedOut: false });
    list = await request(app).get("/api/visits/on-site").set(reception.auth);
    expect(list.body.data).toHaveLength(0);
  });

  it("refuses invalid moves with 409", async () => {
    const visit = await expect_("Gus");
    expect((await post(`/${visit.id}/check-out`)).status).toBe(409);
    await post(`/${visit.id}/check-in`);
    const again = await post(`/${visit.id}/check-in`);
    expect(again.status).toBe(409);
    expect(again.body.errors[0].field).toBe("status");
  });

  it("still checks in when the email provider fails", async () => {
    setEmailProvider({ name: "broken", send: () => Promise.reject(new Error("down")) });
    const visit = await expect_("Hal");
    expect((await post(`/${visit.id}/check-in`)).status).toBe(200);
  });

  it("only one of two simultaneous check-ins wins", async () => {
    const visit = await expect_("Ian");
    const results = await Promise.all([post(`/${visit.id}/check-in`), post(`/${visit.id}/check-in`)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it("lists today's expected visits, earliest first", async () => {
    const { start } = dayRangeInZone(new Date(), "UTC");
    const later = await expect_("Jo", new Date(start.getTime() + 10 * 3600 * 1000));
    const earlier = await expect_("Kai", new Date(start.getTime() + 8 * 3600 * 1000));
    await expect_("Lou", new Date(start.getTime() + DAY + 3600 * 1000)); // tomorrow
    const res = await request(app).get("/api/visits/expected-today").set(reception.auth);
    expect(res.body.data.map((v: { id: string }) => v.id)).toEqual([earlier.id, later.id]);
  });
});

describe("walk-in", () => {
  it("creates the visitor and checks them in at once", async () => {
    const res = await post("/walk-in", {
      visitor: { firstname: "Max", lastname: "Walker", phone: "+63 917 000 1111" },
      hostId,
      purpose: "Delivery",
    });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      type: "walk_in",
      status: "checked_in",
      checkedInBy: reception.user.id,
      visitorId: { firstname: "Max" },
      hostId: { name: "Hannah Host" },
    });
    await vi.waitFor(() => expect(email.sent).toHaveLength(1));
    expect(email.last().text).toContain("as a walk-in");
  });

  it("reuses a visitor matched by phone, and refuses a second check-in", async () => {
    const existing = await addVisitor("Nia", { phone: "0917-000-2222" });
    const first = await post("/walk-in", {
      visitor: { firstname: "Nia", lastname: "Typo", phone: "0917 000 2222" },
      hostId,
      purpose: "Interview",
    });
    expect(first.body.data.visitorId.id).toBe(existing.id);

    const second = await post("/walk-in", { visitorId: existing.id, hostId, purpose: "Again" });
    expect(second.status).toBe(409);
    expect(await Visit.countDocuments()).toBe(1);
  });

  it("validates the host and the visitor choice", async () => {
    const visitor = await addVisitor("Oli");
    expect((await post("/walk-in", { visitorId: visitor.id, hostId: visitor.id, purpose: "x" })).status).toBe(400);
    const neither = await post("/walk-in", { hostId, purpose: "x" });
    expect(neither.status).toBe(400);
    expect(neither.body.errors[0].field).toBe("body.visitorId");
  });
});

describe("badge", () => {
  it("returns what the badge prints, with the QR as a data URL", async () => {
    await Site.updateOne({ _id: siteId }, { name: "Demo HQ", badgeLabelSize: "62mm", timezone: "Asia/Manila" });
    const visit = await expect_("Pia", new Date(), { company: "Globex" });
    await post(`/${visit.id}/check-in`);
    const res = await request(app).get(`/api/visits/${visit.id}/badge`).set(reception.auth);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      visitorName: "Pia Tester",
      company: "Globex",
      hostName: "Hannah Host",
      siteName: "Demo HQ",
      labelSize: "62mm",
      timezone: "Asia/Manila",
      status: "checked_in",
    });
    expect(res.body.data.qr).toMatch(/^data:image\/png;base64,/);
    // No contact details on the badge.
    expect(JSON.stringify(res.body.data)).not.toContain("pia@example.com");
  });

  it("has no badge once checked out", async () => {
    const visit = await expect_("Quin");
    await post(`/${visit.id}/check-in`);
    await post(`/${visit.id}/check-out`);
    expect((await request(app).get(`/api/visits/${visit.id}/badge`).set(reception.auth)).status).toBe(409);
  });
});

describe("permissions", () => {
  it("hosts cannot use the front desk", async () => {
    const host = await loginAs("host");
    const visit = await expect_("Rex");
    expect((await lookup(visit.qrToken, host.auth)).status).toBe(403);
    expect((await post(`/${visit.id}/check-in`, {}, host.auth)).status).toBe(403);
    expect((await request(app).get("/api/visits/on-site").set(host.auth)).status).toBe(403);
  });

  it("a visit at another site is not found", async () => {
    const otherSite = await Site.create({ name: "Elsewhere", timezone: "UTC" });
    const outsider = await Visitor.create({ firstname: "Sam", lastname: "Out", siteId: otherSite._id });
    const otherHost = await createUser({ name: "Other", email: "other@example.com", role: "host", siteId: otherSite._id });
    const visit = await createVisit({
      visitorId: outsider.id,
      hostId: otherHost.id,
      siteId: String(otherSite._id),
      purpose: "x",
      type: "pre_registered",
      expectedAt: new Date(),
    });
    expect((await post(`/${visit.id}/check-in`)).status).toBe(404);
    expect((await lookup(visit.qrToken)).body.data.visits).toHaveLength(0);
  });
});
