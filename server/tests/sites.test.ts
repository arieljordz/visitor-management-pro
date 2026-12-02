import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import Site from "../src/models/Site.model";
import Visitor from "../src/models/Visitor.model";
import { findOrCreateVisitor } from "../src/services/visitor.service";
import { loginAs, testSite } from "./helpers/factory";

let siteId: string;

beforeEach(async () => {
  siteId = String((await testSite())._id);
});

describe("sites API", () => {
  it("lets every role read its own site", async () => {
    for (const role of ["admin", "receptionist", "host"] as const) {
      const { auth } = await loginAs(role);
      const res = await request(app).get(`/api/sites/${siteId}`).set(auth);
      expect(res.status).toBe(200);
      expect(res.body.data).toMatchObject({ id: siteId, timezone: "UTC", badgeLabelSize: "4x3" });
    }
  });

  it("hides other sites from non-admins", async () => {
    const other = await Site.create({ name: "Branch", timezone: "UTC" });
    const { auth } = await loginAs("host");
    expect((await request(app).get(`/api/sites/${other.id}`).set(auth)).status).toBe(404);
  });

  it("lets an admin update the site and validates the fields", async () => {
    const { auth } = await loginAs("admin");
    const ok = await request(app)
      .patch(`/api/sites/${siteId}`)
      .set(auth)
      .send({ name: "HQ", timezone: "Asia/Manila", badgeLabelSize: "62mm", address: "1 Ayala Ave" });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ name: "HQ", timezone: "Asia/Manila", badgeLabelSize: "62mm" });

    const badZone = await request(app).patch(`/api/sites/${siteId}`).set(auth).send({ timezone: "Mars/Olympus" });
    expect(badZone.status).toBe(400);
    expect(badZone.body.errors[0].field).toBe("body.timezone");

    const badSize = await request(app).patch(`/api/sites/${siteId}`).set(auth).send({ badgeLabelSize: "A4" });
    expect(badSize.status).toBe(400);

    expect((await request(app).patch(`/api/sites/${siteId}`).set(auth).send({})).status).toBe(400);
  });

  it("does not let a receptionist or host change the site", async () => {
    for (const role of ["receptionist", "host"] as const) {
      const { auth } = await loginAs(role);
      expect((await request(app).patch(`/api/sites/${siteId}`).set(auth).send({ name: "Mine" })).status).toBe(403);
    }
  });

  it("keeps visitors to their own site", async () => {
    const other = await Site.create({ name: "Branch", timezone: "UTC" });
    const elsewhere = await Visitor.create({ firstname: "Far", lastname: "Away", siteId: other._id });
    const { auth } = await loginAs("receptionist");
    expect((await request(app).get(`/api/visitors/${elsewhere.id}`).set(auth)).status).toBe(404);
    expect((await request(app).get("/api/visitors").set(auth)).body.meta.total).toBe(0);
  });
});

describe("findOrCreateVisitor", () => {
  it("creates a visitor when nothing matches", async () => {
    const { visitor, created } = await findOrCreateVisitor({ firstname: "New", lastname: "Person" }, siteId);
    expect(created).toBe(true);
    expect(String(visitor.siteId)).toBe(siteId);
  });

  it("matches by email first, case-insensitively", async () => {
    const existing = await Visitor.create({ firstname: "Ann", lastname: "Lee", email: "ann@example.com", siteId });
    const { visitor, created } = await findOrCreateVisitor(
      { firstname: "Ann", lastname: "Lee", email: "ANN@Example.com" },
      siteId,
    );
    expect(created).toBe(false);
    expect(visitor.id).toBe(existing.id);
  });

  it("then matches by phone, ignoring formatting", async () => {
    const existing = await Visitor.create({ firstname: "Ben", lastname: "Ong", phone: "+63 917-555 0101", siteId });
    const { visitor, created } = await findOrCreateVisitor(
      { firstname: "Ben", lastname: "Ong", phone: "639175550101" },
      siteId,
    );
    expect(created).toBe(false);
    expect(visitor.id).toBe(existing.id);
  });

  it("fills in missing details without overwriting stored ones", async () => {
    await Visitor.create({ firstname: "Cy", lastname: "Tan", email: "cy@example.com", company: "Acme", siteId });
    const { visitor } = await findOrCreateVisitor(
      { firstname: "Cy", lastname: "Tan", email: "cy@example.com", company: "Typo Inc", phone: "0917 123 4567" },
      siteId,
    );
    expect(visitor.company).toBe("Acme");
    expect(visitor.phone).toBe("0917 123 4567");
  });

  it("does not match a visitor at another site", async () => {
    const other = await Site.create({ name: "Branch", timezone: "UTC" });
    await Visitor.create({ firstname: "Di", lastname: "Go", email: "di@example.com", siteId: other._id });
    const { created } = await findOrCreateVisitor({ firstname: "Di", lastname: "Go", email: "di@example.com" }, siteId);
    expect(created).toBe(true);
  });
});
