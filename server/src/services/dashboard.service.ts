// services/dashboard.service.ts
// The dashboard's numbers and lists, for the viewer's site and its time zone.
// Hosts get the same summary limited to their own visitors.
import { Types } from "mongoose";
import Visit from "../models/Visit.model";
import Appointment from "../models/Appointment.model";
import Site from "../models/Site.model";
import type { AuthUser } from "../types/auth.types";
import { dayRangeInZone, startOfWeekInZone } from "../utils/timezone";
import { requireSiteId } from "./site.service";

const VISITOR_FIELDS = "firstname lastname fullname company";
const LIST_SIZE = 10;

export const dashboardSummary = async (viewer: AuthUser, now: Date = new Date()) => {
  const siteId = requireSiteId(viewer);
  const timezone = (await Site.findById(siteId).select("timezone"))?.timezone ?? "UTC";
  const { start: todayStart, end: todayEnd } = dayRangeInZone(now, timezone);
  const weekStart = startOfWeekInZone(now, timezone);

  const scope: Record<string, unknown> = { siteId: new Types.ObjectId(siteId) };
  if (viewer.role === "host") scope.hostId = new Types.ObjectId(viewer.id);
  const today = { $gte: todayStart, $lt: todayEnd };

  const list = (filter: Record<string, unknown>, sort: Record<string, 1 | -1>) =>
    Visit.find({ ...scope, ...filter })
      .select("-qrToken")
      .sort(sort)
      .limit(LIST_SIZE)
      .populate("visitorId", VISITOR_FIELDS)
      .populate("hostId", "name");

  const [onSiteNow, expectedToday, checkedInToday, noShowsThisWeek, pendingApprovals, expected, recentCheckIns] =
    await Promise.all([
      Visit.countDocuments({ ...scope, status: "checked_in" }),
      Visit.countDocuments({ ...scope, status: "expected", expectedAt: today }),
      Visit.countDocuments({ ...scope, checkInAt: today }),
      // No-shows are set by the nightly job, so this counts this week's earlier days.
      Visit.countDocuments({ ...scope, status: "no_show", expectedAt: { $gte: weekStart, $lt: todayEnd } }),
      Appointment.countDocuments({ ...scope, status: "pending" }),
      list({ status: "expected", expectedAt: today }, { expectedAt: 1 }),
      list({ checkInAt: { $ne: null } }, { checkInAt: -1 }),
    ]);

  return {
    scope: viewer.role === "host" ? ("host" as const) : ("site" as const),
    timezone,
    counts: { onSiteNow, expectedToday, checkedInToday, noShowsThisWeek, pendingApprovals },
    expectedToday: expected,
    recentCheckIns,
  };
};
