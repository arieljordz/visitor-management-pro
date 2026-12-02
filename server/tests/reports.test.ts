import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/app";
import Site from "../src/models/Site.model";
import { CSV_COLUMNS, csvCell } from "../src/services/report.service";
import { createUser, insertVisit, loginAs, testSite } from "./helpers/factory";

let siteId: string;
let reception: Awaited<ReturnType<typeof loginAs>>;
let hannahId: string;
let ottoId: string;

const at = (iso: string) => new Date(iso);
const list = (query: Record<string, string> = {}, as = reception.auth) =>
  request(app).get("/api/visits").query(query).set(as);
const exportCsv = (query: Record<string, string> = {}, as = reception.auth) =>
  request(app)
    .get("/api/visits/export.csv")
    .query(query)
    .set(as)
    .buffer(true)
    .parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => done(null, Buffer.concat(chunks).toString("utf8")));
    });
const names = (res: request.Response) =>
  res.body.data.map((v: { visitorId: { firstname: string } }) => v.visitorId.firstname);

beforeEach(async () => {
  const site = await testSite();
  // Manila (UTC+8): a visit at 01:00 local time is on the previous UTC day.
  await Site.updateOne({ _id: site._id }, { timezone: "Asia/Manila" });
  siteId = String(site._id);
  reception = await loginAs("receptionist");
  hannahId = (await createUser({ name: "Hannah Host", email: "hannah@example.com", role: "host" })).id;
  ottoId = (await createUser({ name: "Otto Other", email: "otto@example.com", role: "host" })).id;

  // Dec 1: Ann checked in and out (Manila 09:00-10:30), for Hannah.
  await insertVisit({
    siteId,
    hostId: hannahId,
    status: "checked_out",
    expectedAt: at("2026-12-01T01:00:00Z"),
    checkInAt: at("2026-12-01T01:05:00Z"),
    checkOutAt: at("2026-12-01T02:35:00Z"),
    visitor: { firstname: "Ann", lastname: "Archer", company: "Acme, Inc.", email: "ann@acme.test" },
  });
  // Dec 2 01:00 Manila (Dec 1 in UTC): Bob, a walk-in for Otto, still on site.
  await insertVisit({
    siteId,
    hostId: ottoId,
    type: "walk_in",
    status: "checked_in",
    checkInAt: at("2026-12-01T17:00:00Z"),
    purpose: "Delivery",
    visitor: { firstname: "Bob", lastname: "Baker", company: "Bakery" },
  });
  // Dec 3: Cy expected by Hannah; a name a spreadsheet would run as a formula.
  await insertVisit({
    siteId,
    hostId: hannahId,
    status: "no_show",
    expectedAt: at("2026-12-03T02:00:00Z"),
    visitor: { firstname: "=HYPERLINK(1)", lastname: "Cy", company: 'Say "hi"' },
  });
});

describe("GET /visits", () => {
  it("lists the site's visits, newest first, with a total", async () => {
    const res = await list();
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(["=HYPERLINK(1)", "Bob", "Ann"]);
    expect(res.body.meta.total).toBe(3);
    expect(res.body.data[2]).toMatchObject({
      status: "checked_out",
      visitorId: { company: "Acme, Inc." },
      hostId: { name: "Hannah Host" },
    });
    expect(res.body.data[0].qrToken).toBeUndefined();
  });

  it("filters by site-local dates, inclusive", async () => {
    expect(names(await list({ from: "2026-12-02", to: "2026-12-02" }))).toEqual(["Bob"]);
    expect(names(await list({ from: "2026-12-01", to: "2026-12-02" }))).toEqual(["Bob", "Ann"]);
    expect(names(await list({ from: "2026-12-03" }))).toEqual(["=HYPERLINK(1)"]);
    expect(names(await list({ to: "2026-12-01" }))).toEqual(["Ann"]);
  });

  it("filters by host, status and search", async () => {
    expect(names(await list({ hostId: ottoId }))).toEqual(["Bob"]);
    expect(names(await list({ status: "no_show" }))).toEqual(["=HYPERLINK(1)"]);
    expect(names(await list({ q: "acme" }))).toEqual(["Ann"]);
    expect(names(await list({ q: "otto" }))).toEqual(["Bob"]); // the host's name
    expect(names(await list({ q: "delivery" }))).toEqual(["Bob"]); // the purpose
    expect(names(await list({ q: "a.c" }))).toEqual([]); // regex characters are literal
  });

  it("sorts and pages", async () => {
    const res = await list({ sortColumn: "visitor", sortOrder: "asc", limit: "2", page: "2" });
    expect(names(res)).toEqual(["Bob"]);
    expect(res.body.meta).toMatchObject({ total: 3, page: 2 });
  });

  it("rejects bad filters", async () => {
    const res = await list({ from: "2026-12-05", to: "2026-12-01" });
    expect(res.status).toBe(400);
    expect((await list({ from: "12/01/2026" })).status).toBe(400);
    expect((await list({ status: "lost" })).status).toBe(400);
  });

  it("shows a host only their own visitors, whatever hostId they ask for", async () => {
    const hannah = await loginAs("host", { name: "Hannah Two" });
    await insertVisit({ siteId, hostId: hannah.user.id, status: "expected", expectedAt: at("2026-12-03T03:00:00Z"), visitor: { firstname: "Dee" } });
    expect(names(await list({}, hannah.auth))).toEqual(["Dee"]);
    expect(names(await list({ hostId: ottoId }, hannah.auth))).toEqual(["Dee"]);
  });

  it("leaves out other sites", async () => {
    const other = await Site.create({ name: "Elsewhere", timezone: "UTC" });
    await insertVisit({ siteId: other._id, hostId: ottoId, status: "checked_in", checkInAt: new Date(), visitor: { firstname: "Zed" } });
    expect(names(await list())).not.toContain("Zed");
  });
});

describe("GET /visits/export.csv", () => {
  it("is a UTF-8 CSV with a byte-order mark, CRLF lines and the expected columns", async () => {
    const res = await exportCsv({ from: "2026-12-01", to: "2026-12-03", sortColumn: "date", sortOrder: "asc" });
    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toBe("text/csv; charset=utf-8");
    expect(res.headers["content-disposition"]).toBe('attachment; filename="visits-2026-12-01-to-2026-12-03.csv"');
    expect(res.headers["x-row-count"]).toBe("3");

    const text = res.body as string;
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text.endsWith("\r\n")).toBe(true);
    const lines = text.slice(1).split("\r\n").slice(0, -1);
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(CSV_COLUMNS.join(","));
    expect(lines[0]).toBe(
      "Date,Visitor,Company,Email,Phone,Host,Purpose,Type,Status,Expected,Checked in,Checked out,Minutes on site,Auto check-out",
    );
    // Site-local times, the comma in the company quoted, the duration in minutes.
    expect(lines[1]).toBe(
      '2026-12-01,Ann Archer,"Acme, Inc.",ann@acme.test,,Hannah Host,Meeting,Pre-registered,Checked out,2026-12-01 09:00,2026-12-01 09:05,2026-12-01 10:35,90,',
    );
    // Local date Dec 2, though it is Dec 1 in UTC.
    expect(lines[2]).toBe("2026-12-02,Bob Baker,Bakery,,,Otto Other,Delivery,Walk-in,On site,,2026-12-02 01:00,,,");
    // A formula becomes text; quotes are doubled.
    expect(lines[3]).toBe(
      "2026-12-03,'=HYPERLINK(1) Cy,\"Say \"\"hi\"\"\",,,Hannah Host,Meeting,Pre-registered,No-show,2026-12-03 10:00,,,,",
    );
  });

  it("applies the same filters as the list", async () => {
    const res = await exportCsv({ q: "bakery" });
    const lines = (res.body as string).split("\r\n").filter(Boolean);
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain("Bob Baker");
  });

  it("is for reception and admins only", async () => {
    const host = await loginAs("host");
    expect((await exportCsv({}, host.auth)).status).toBe(403);
    expect((await request(app).get("/api/visits/export.csv")).status).toBe(401);
  });
});

describe("csvCell", () => {
  it("quotes, escapes and defuses formulas", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell(null)).toBe("");
    expect(csvCell(42)).toBe("42");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('say "x"')).toBe('"say ""x"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(" padded")).toBe('" padded"');
    for (const risky of ["=1+1", "+1", "-1", "@SUM(A1)"]) expect(csvCell(risky)).toBe(`'${risky}`);
  });
});
