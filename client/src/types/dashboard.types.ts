import type { Visit } from "@/types/visit.types";

export interface DashboardCounts {
  onSiteNow: number;
  expectedToday: number;
  checkedInToday: number;
  noShowsThisWeek: number;
  pendingApprovals: number;
}

/** GET /dashboard/summary. "host" scope: only the signed-in host's visitors. */
export interface DashboardSummary {
  scope: "site" | "host";
  timezone: string;
  counts: DashboardCounts;
  /** Still expected today, soonest first (up to 10). */
  expectedToday: Visit[];
  /** Latest arrivals, newest first (up to 10). */
  recentCheckIns: Visit[];
}
