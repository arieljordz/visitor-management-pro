import { describe, expect, it } from "vitest";
import {
  APPOINTMENT_STATUSES,
  APPOINTMENT_TRANSITIONS,
  VISIT_STATUSES,
  VISIT_TRANSITIONS,
  assertTransition,
  canTransition,
} from "../src/utils/transitions";
import { AppError } from "../src/middleware/error.middleware";

// Every (from, to) pair, so a rule added or removed by accident fails here.
const allPairs = <S extends string>(statuses: readonly S[]) =>
  statuses.flatMap((from) => statuses.map((to) => [from, to] as const));

describe("appointment transitions", () => {
  const allowed = new Set(["pending→approved", "pending→declined", "approved→cancelled"]);

  it.each(allPairs(APPOINTMENT_STATUSES))("%s → %s", (from, to) => {
    expect(canTransition(APPOINTMENT_TRANSITIONS, from, to)).toBe(allowed.has(`${from}→${to}`));
  });
});

describe("visit transitions", () => {
  const allowed = new Set([
    "expected→checked_in",
    "expected→no_show",
    "expected→cancelled",
    "checked_in→checked_out",
  ]);

  it.each(allPairs(VISIT_STATUSES))("%s → %s", (from, to) => {
    expect(canTransition(VISIT_TRANSITIONS, from, to)).toBe(allowed.has(`${from}→${to}`));
  });

  it("final states allow nothing", () => {
    for (const s of ["checked_out", "no_show", "cancelled"] as const) expect(VISIT_TRANSITIONS[s]).toEqual([]);
  });
});

describe("assertTransition", () => {
  it("passes an allowed change", () => {
    expect(() => assertTransition("visit", VISIT_TRANSITIONS, "expected", "checked_in")).not.toThrow();
  });

  it("throws a 409 naming the allowed targets", () => {
    let error: unknown;
    try {
      assertTransition("visit", VISIT_TRANSITIONS, "expected", "checked_out");
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).statusCode).toBe(409);
    expect((error as AppError).message).toMatch(/expected to checked_out.*checked_in, no_show, cancelled/);
  });

  it("says 'none' for a final state", () => {
    expect(() => assertTransition("appointment", APPOINTMENT_TRANSITIONS, "declined", "approved")).toThrow(
      /allowed: none/,
    );
  });
});
