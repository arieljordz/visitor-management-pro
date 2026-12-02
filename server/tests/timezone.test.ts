import { describe, expect, it } from "vitest";
import { dayRangeInZone, formatInZone } from "../src/utils/timezone";

const range = (at: string, zone: string) => {
  const r = dayRangeInZone(new Date(at), zone);
  return [r.start.toISOString(), r.end.toISOString()];
};

describe("dayRangeInZone", () => {
  it("uses the site's calendar day, not UTC's", () => {
    // 01:30 on Dec 3 in Manila is still Dec 2 in UTC.
    expect(range("2026-12-02T17:30:00Z", "Asia/Manila")).toEqual(["2026-12-02T16:00:00.000Z", "2026-12-03T16:00:00.000Z"]);
    expect(range("2026-12-02T17:30:00Z", "UTC")).toEqual(["2026-12-02T00:00:00.000Z", "2026-12-03T00:00:00.000Z"]);
  });

  it("handles zones behind UTC and the start of the day itself", () => {
    expect(range("2026-12-02T05:00:00Z", "America/New_York")).toEqual(["2026-12-02T05:00:00.000Z", "2026-12-03T05:00:00.000Z"]);
  });

  it("has 23 or 25 hours on daylight-saving changes", () => {
    expect(range("2026-03-08T12:00:00Z", "America/New_York")).toEqual(["2026-03-08T05:00:00.000Z", "2026-03-09T04:00:00.000Z"]);
    expect(range("2026-11-01T12:00:00Z", "America/New_York")).toEqual(["2026-11-01T04:00:00.000Z", "2026-11-02T05:00:00.000Z"]);
  });
});

describe("formatInZone", () => {
  it("formats in the zone with plain spaces", () => {
    expect(formatInZone(new Date("2026-12-08T06:30:00Z"), "Asia/Manila")).toBe("Tue, Dec 8, 2026, 2:30 PM GMT+8");
  });
});
