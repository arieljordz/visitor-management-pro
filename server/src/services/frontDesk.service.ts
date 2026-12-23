// services/frontDesk.service.ts
// Reception's view of visits: find a visitor (QR token or text), check in and out,
// record walk-ins, the on-site list and badge data. Every query is limited to the
// viewer's site; status changes go through visit.service (transition rules).
import { Types } from "mongoose";
import Visit, { type IVisitDocument } from "../models/Visit.model";
import Visitor from "../models/Visitor.model";
import User from "../models/User.model";
import Site from "../models/Site.model";
import { AppError } from "../middleware/error.middleware";
import { escapeRegex } from "../utils/helpers";
import { dayRangeInZone, formatInZone } from "../utils/timezone";
import { qrDataUrl } from "../utils/qr";
import type { AuthUser } from "../types/auth.types";
import { requireSiteId } from "./site.service";
import { createVisit, transitionVisit } from "./visit.service";
import { findOrCreateVisitor, type VisitorInput } from "./visitor.service";
import { notify } from "./appointmentNotifications";
import { sendHostArrival } from "./frontDeskNotifications";

const VISITOR_FIELDS = "firstname lastname fullname email phone company";
const HOST_FIELDS = "name email";

const notFound = () => new AppError("Visit not found", 404);

// Visits with the visitor and host filled in: the shape every front-desk endpoint returns.
const findOneVisit = (filter: Record<string, unknown>) =>
  Visit.findOne(filter).populate("visitorId", VISITOR_FIELDS).populate("hostId", HOST_FIELDS);
const findVisits = (filter: Record<string, unknown>) =>
  Visit.find(filter).populate("visitorId", VISITOR_FIELDS).populate("hostId", HOST_FIELDS);

const siteTimezone = async (siteId: string) => (await Site.findById(siteId).select("timezone"))?.timezone ?? "UTC";

const getPopulated = async (id: string, siteId: string) => {
  const visit = await findOneVisit({ _id: id, siteId: new Types.ObjectId(siteId) });
  if (!visit) throw notFound();
  return visit;
};

export interface LookupResult {
  /** "token" when q was a visit's QR token (exact match); otherwise "search". */
  match: "token" | "search";
  /** Today's expected visits and anyone on site, matching q. */
  visits: Awaited<ReturnType<typeof findVisits>>;
  /** Visitors matching q who have no visit in `visits`, for starting a walk-in. */
  visitors: InstanceType<typeof Visitor>[];
}

/**
 * One box for everything the front desk types or scans. A QR token is an exact match
 * on any visit at the site (so a checked-in visitor's badge offers check-out); text
 * searches the visitor's name, email, phone and company among today's expected visits
 * and everyone currently on site.
 */
export const lookup = async (q: string, viewer: AuthUser): Promise<LookupResult> => {
  const siteId = requireSiteId(viewer);
  const site = new Types.ObjectId(siteId);
  const term = q.trim();

  const byToken = await findOneVisit({ siteId: site, qrToken: term });
  if (byToken) return { match: "token", visits: [byToken], visitors: [] };

  const rx = { $regex: escapeRegex(term), $options: "i" };
  const visitors = await Visitor.find({
    siteId: site,
    $or: [{ fullname: rx }, { firstname: rx }, { lastname: rx }, { email: rx }, { phone: rx }, { company: rx }],
  })
    .select(VISITOR_FIELDS)
    .sort({ fullname: 1 })
    .limit(20);
  if (!visitors.length) return { match: "search", visits: [], visitors: [] };

  const { start, end } = dayRangeInZone(new Date(), await siteTimezone(siteId));
  const visits = await findVisits({
    siteId: site,
    visitorId: { $in: visitors.map((v) => v._id) },
    $or: [{ status: "expected", expectedAt: { $gte: start, $lt: end } }, { status: "checked_in" }],
  })
    .sort({ status: 1, expectedAt: 1 })
    .limit(20);
  const withVisit = new Set(visits.map((v) => String((v.visitorId as unknown as { _id: Types.ObjectId })._id)));
  return {
    match: "search",
    visits,
    visitors: visitors.filter((v) => !withVisit.has(String(v._id))).slice(0, 10),
  };
};

const announceArrival = (visit: IVisitDocument) =>
  void notify("hostArrival", () => sendHostArrival(String(visit._id)));

/** An expected visit can only be checked in on its own day (the site's calendar day). */
const assertExpectedToday = async (id: string, siteId: string) => {
  const visit = await Visit.findOne({ _id: id, siteId: new Types.ObjectId(siteId) }).select("status expectedAt");
  if (!visit) throw notFound();
  if (visit.status !== "expected" || !visit.expectedAt) return; // transition rules decide the rest
  const timezone = await siteTimezone(siteId);
  const { start, end } = dayRangeInZone(new Date(), timezone);
  if (visit.expectedAt >= start && visit.expectedAt < end) return;
  throw new AppError(
    `This visit is expected on ${formatInZone(visit.expectedAt, timezone)}, not today. Record a walk-in if they are here now.`,
    409,
    [{ field: "expectedAt", message: "Not expected today" }],
  );
};

/** Checks in an expected visitor and emails the host. 409 on the wrong day or if already on site. */
export const checkIn = async (id: string, viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  await assertExpectedToday(id, siteId);
  const visit = await transitionVisit(id, "checked_in", { actorId: viewer.id, siteId });
  announceArrival(visit);
  return getPopulated(id, siteId);
};

export const checkOut = async (id: string, viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  await transitionVisit(id, "checked_out", { actorId: viewer.id, siteId });
  return getPopulated(id, siteId);
};

export interface WalkInInput {
  visitorId?: string;
  visitor?: VisitorInput;
  hostId: string;
  purpose: string;
}

/** Finds or creates the visitor and checks them in straight away. */
export const walkIn = async (input: WalkInInput, viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  const site = new Types.ObjectId(siteId);
  if (!(await User.exists({ _id: input.hostId, siteId: site, isActive: true }))) {
    throw new AppError("Host not found", 400, [{ field: "hostId", message: "Host not found" }]);
  }

  let visitorId: string;
  if (input.visitor) {
    visitorId = String((await findOrCreateVisitor(input.visitor, siteId)).visitor._id);
  } else {
    if (!(await Visitor.exists({ _id: input.visitorId, siteId: site }))) {
      throw new AppError("Visitor not found", 400, [{ field: "visitorId", message: "Visitor not found" }]);
    }
    visitorId = input.visitorId!;
  }

  // Refused with 409 if the visitor is already on site (unique index, see Visit.model).
  const visit = await createVisit({
    visitorId,
    hostId: input.hostId,
    siteId,
    purpose: input.purpose,
    type: "walk_in",
    actorId: viewer.id,
  });
  announceArrival(visit);
  return getPopulated(String(visit._id), siteId);
};

/** Everyone checked in at the site now, most recent first. */
export const onSite = async (viewer: AuthUser) => {
  const site = new Types.ObjectId(requireSiteId(viewer));
  return findVisits({ siteId: site, status: "checked_in" }).sort({ checkInAt: -1 }).limit(500);
};

/** Visits expected today (site time) that have not arrived yet, earliest first. */
export const expectedToday = async (viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  const { start, end } = dayRangeInZone(new Date(), await siteTimezone(siteId));
  return findVisits({ siteId: new Types.ObjectId(siteId), status: "expected", expectedAt: { $gte: start, $lt: end } })
    .sort({ expectedAt: 1 })
    .limit(500);
};

const BADGE_STATUSES = new Set(["expected", "checked_in"]);

/** What the printed badge shows. Only for a visit that is expected or on site. */
export const badge = async (id: string, viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  const visit = await getPopulated(id, siteId);
  if (!BADGE_STATUSES.has(visit.status)) {
    throw new AppError(`No badge for a visit that is ${visit.status.replace("_", " ")}`, 409, [
      { field: "status", message: `Visit is ${visit.status}` },
    ]);
  }
  const site = await Site.findById(siteId);
  const visitor = visit.visitorId as unknown as { firstname: string; lastname: string; fullname?: string; company?: string };
  const host = visit.hostId as unknown as { name: string };
  return {
    visitId: String(visit._id),
    status: visit.status,
    type: visit.type,
    visitorName: visitor?.fullname || `${visitor?.firstname ?? ""} ${visitor?.lastname ?? ""}`.trim(),
    company: visitor?.company ?? null,
    hostName: host?.name ?? null,
    purpose: visit.purpose,
    /** When the badge is for: check-in time, or the expected time before arrival. */
    date: visit.checkInAt ?? visit.expectedAt ?? visit.createdAt,
    siteName: site?.name ?? "",
    timezone: site?.timezone ?? "UTC",
    labelSize: site?.badgeLabelSize ?? "4x3",
    qr: await qrDataUrl(visit.qrToken),
  };
};
