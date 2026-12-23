import { describe, expect, it } from "vitest";
import { describeOpenWork } from "./useUsersData";

describe("describeOpenWork", () => {
  it.each([
    [0, 0, ""],
    [1, 0, "1 upcoming visit"],
    [0, 2, "2 pending requests"],
    [3, 1, "3 upcoming visits and 1 pending request"],
  ])("%i visits, %i requests", (upcomingVisits, pendingRequests, text) => {
    expect(describeOpenWork({ upcomingVisits, pendingRequests })).toBe(text);
  });
});
