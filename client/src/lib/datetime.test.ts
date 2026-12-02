import { describe, expect, it } from "vitest";
import { addDays, formatDateTime, localDateKey, toZonedInputValue, zonedInputToUtcIso } from "./datetime";

describe("site time zone conversions", () => {
  it("converts a Manila wall time to UTC and back", () => {
    expect(zonedInputToUtcIso("2026-12-12T09:30", "Asia/Manila")).toBe("2026-12-12T01:30:00.000Z");
    expect(toZonedInputValue("2026-12-12T01:30:00.000Z", "Asia/Manila")).toBe("2026-12-12T09:30");
  });

  it("crosses the date line correctly", () => {
    expect(zonedInputToUtcIso("2026-12-12T03:00", "Asia/Manila")).toBe("2026-12-11T19:00:00.000Z");
    expect(toZonedInputValue("2026-12-11T19:00:00.000Z", "Asia/Manila")).toBe("2026-12-12T03:00");
  });

  it("uses the offset in effect on that date in daylight-saving zones", () => {
    expect(zonedInputToUtcIso("2026-07-01T09:00", "America/New_York")).toBe("2026-07-01T13:00:00.000Z");
    expect(zonedInputToUtcIso("2026-12-01T09:00", "America/New_York")).toBe("2026-12-01T14:00:00.000Z");
  });

  it("moves a time in the spring-forward gap to a real instant", () => {
    // 02:30 does not exist in New York on 2026-03-08; it must not throw or go backwards.
    const iso = zonedInputToUtcIso("2026-03-08T02:30", "America/New_York");
    expect(["2026-03-08T06:30:00.000Z", "2026-03-08T07:30:00.000Z"]).toContain(iso);
  });

  it("round-trips UTC", () => {
    expect(zonedInputToUtcIso("2026-01-01T00:00", "UTC")).toBe("2026-01-01T00:00:00.000Z");
  });

  it("formats in the site zone, not the browser's", () => {
    expect(formatDateTime("2026-12-12T01:30:00.000Z", "Asia/Manila")).toBe("Dec 12, 2026, 9:30 AM");
    expect(formatDateTime("2026-12-12T01:30:00.000Z", "UTC")).toBe("Dec 12, 2026, 1:30 AM");
  });

  it("rejects malformed input", () => {
    expect(() => zonedInputToUtcIso("12/12/2026 9:30", "UTC")).toThrow();
  });
});

describe("site calendar dates", () => {
  it("reads today's date in the site zone", () => {
    // 01:30 on Dec 3 in Manila is Dec 2 in UTC.
    expect(localDateKey("2026-12-02T17:30:00Z", "Asia/Manila")).toBe("2026-12-03");
    expect(localDateKey("2026-12-02T17:30:00Z", "UTC")).toBe("2026-12-02");
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-03", -6)).toBe("2026-11-27");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2024-03-01", -1)).toBe("2024-02-29");
  });
});
