import { describe, expect, it } from "vitest";
import { formatDateTime, toZonedInputValue, zonedInputToUtcIso } from "./datetime";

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
