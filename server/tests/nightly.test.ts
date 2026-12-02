import { beforeEach, describe, expect, it, vi } from "vitest";
import cron from "node-cron";
import Site from "../src/models/Site.model";
import Visit from "../src/models/Visit.model";
import { runNightly, startJobs } from "../src/jobs/nightly";
import { createUser, insertVisit, testSite } from "./helpers/factory";

// 10:00 on Thursday Dec 3 in Manila (UTC+8); still 21:00 on Wednesday Dec 2 in New York.
const NOW = new Date("2026-12-03T02:00:00Z");
const at = (iso: string) => new Date(iso);

let siteId: string;
let hostId: string;

beforeEach(async () => {
  const site = await testSite();
  await Site.updateOne({ _id: site._id }, { timezone: "Asia/Manila" });
  siteId = String(site._id);
  hostId = (await createUser({ name: "Hannah Host", email: "hannah@example.com", role: "host" })).id;
});

const visit = (fields: Partial<Parameters<typeof insertVisit>[0]>) =>
  insertVisit({ siteId, hostId, ...fields });
const reload = async (id: unknown) => (await Visit.findById(id))!;

describe("runNightly", () => {
  it("checks out visitors left from an earlier day at the end of that day", async () => {
    const yesterday = await visit({ status: "checked_in", checkInAt: at("2026-12-02T01:00:00Z") }); // Dec 2, 09:00
    const lateYesterday = await visit({ status: "checked_in", checkInAt: at("2026-12-02T15:30:00Z") }); // Dec 2, 23:30
    const today = await visit({ status: "checked_in", checkInAt: at("2026-12-03T00:30:00Z") }); // Dec 3, 08:30

    const result = await runNightly(NOW);
    expect(result).toMatchObject({ autoCheckedOut: 2, noShows: 0 });

    for (const v of [yesterday, lateYesterday]) {
      const after = await reload(v._id);
      expect(after.status).toBe("checked_out");
      expect(after.autoCheckedOut).toBe(true);
      expect(after.checkedOutBy ?? null).toBeNull();
      // Manila midnight that ends Dec 2.
      expect(after.checkOutAt!.toISOString()).toBe("2026-12-02T16:00:00.000Z");
    }
    const still = await reload(today._id);
    expect(still.status).toBe("checked_in");
    expect(still.autoCheckedOut).toBe(false);
  });

  it("marks visits still expected from an earlier day as no-shows", async () => {
    const missed = await visit({ status: "expected", expectedAt: at("2026-12-02T01:00:00Z") });
    const laterToday = await visit({ status: "expected", expectedAt: at("2026-12-03T06:00:00Z") });
    const cancelled = await visit({ status: "cancelled", expectedAt: at("2026-12-01T01:00:00Z") });

    expect(await runNightly(NOW)).toMatchObject({ autoCheckedOut: 0, noShows: 1 });
    expect((await reload(missed._id)).status).toBe("no_show");
    expect((await reload(laterToday._id)).status).toBe("expected");
    expect((await reload(cancelled._id)).status).toBe("cancelled");
  });

  it("uses each site's own day, not UTC's", async () => {
    // 01:00 on Dec 3 in Manila is Dec 2 in UTC: already today for this site.
    const earlyToday = await visit({ status: "checked_in", checkInAt: at("2026-12-02T17:00:00Z") });
    const expectedEarlyToday = await visit({ status: "expected", expectedAt: at("2026-12-02T17:00:00Z") });

    // New York is still on Dec 2: its morning visitors are not left over yet.
    const ny = await Site.create({ name: "New York", timezone: "America/New_York" });
    const nyVisit = await insertVisit({
      siteId: ny._id,
      hostId,
      status: "checked_in",
      checkInAt: at("2026-12-02T14:00:00Z"), // Dec 2, 09:00 in New York
    });

    const result = await runNightly(NOW);
    expect(result).toEqual({ sites: 2, autoCheckedOut: 0, noShows: 0 });
    expect((await reload(earlyToday._id)).status).toBe("checked_in");
    expect((await reload(expectedEarlyToday._id)).status).toBe("expected");
    expect((await reload(nyVisit._id)).status).toBe("checked_in");

    // Once New York's day is over (01:00 Dec 3 there), its visitor is checked out at its midnight.
    await runNightly(at("2026-12-03T06:00:00Z"));
    const after = await reload(nyVisit._id);
    expect(after.status).toBe("checked_out");
    expect(after.checkOutAt!.toISOString()).toBe("2026-12-03T05:00:00.000Z");
  });

  it("changes nothing when run again", async () => {
    await visit({ status: "checked_in", checkInAt: at("2026-12-01T03:00:00Z") });
    await visit({ status: "expected", expectedAt: at("2026-12-01T03:00:00Z") });
    expect(await runNightly(NOW)).toMatchObject({ autoCheckedOut: 1, noShows: 1 });
    expect(await runNightly(NOW)).toMatchObject({ autoCheckedOut: 0, noShows: 0 });
  });

  it("leaves visits that were already checked out alone", async () => {
    const done = await visit({
      status: "checked_out",
      checkInAt: at("2026-12-02T01:00:00Z"),
      checkOutAt: at("2026-12-02T03:00:00Z"),
    });
    await runNightly(NOW);
    const after = await reload(done._id);
    expect(after.checkOutAt!.toISOString()).toBe("2026-12-02T03:00:00.000Z");
    expect(after.autoCheckedOut).toBe(false);
  });
});

describe("startJobs", () => {
  it("schedules nothing under test", () => {
    const schedule = vi.spyOn(cron, "schedule");
    startJobs();
    expect(schedule).not.toHaveBeenCalled();
    schedule.mockRestore();
  });
});
