import type { Visitor, VisitorInput } from "@/types/visitor.types";
import type { UserHost } from "@/types/user.types";

export const VISIT_STATUSES = ["expected", "checked_in", "checked_out", "no_show", "cancelled"] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

export const VISIT_STATUS_LABELS: Record<VisitStatus, string> = {
  expected: "Expected",
  checked_in: "On site",
  checked_out: "Checked out",
  no_show: "No-show",
  cancelled: "Cancelled",
};

export type VisitType = "pre_registered" | "walk_in";

/** A visit as the front-desk endpoints return it: visitor and host filled in. */
export interface Visit {
  id: string;
  visitorId: Visitor;
  hostId: UserHost;
  appointmentId?: string | null;
  siteId: string;
  purpose: string;
  type: VisitType;
  status: VisitStatus;
  /** ISO date-times in UTC. */
  expectedAt?: string | null;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  checkedInBy?: string | null;
  checkedOutBy?: string | null;
  autoCheckedOut: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LookupResult {
  /** "token": q was a visit's QR token (exact match); "search": a text search. */
  match: "token" | "search";
  visits: Visit[];
  /** Matching visitors without a visit today, for starting a walk-in. */
  visitors: Visitor[];
}

export interface WalkInPayload {
  visitorId?: string;
  visitor?: VisitorInput;
  hostId: string;
  purpose: string;
}

export type BadgeLabelSize = "4x3" | "62mm";

export interface BadgeData {
  visitId: string;
  status: VisitStatus;
  type: VisitType;
  visitorName: string;
  company: string | null;
  hostName: string | null;
  purpose: string;
  date: string;
  siteName: string;
  timezone: string;
  labelSize: BadgeLabelSize;
  /** PNG data URL encoding only the visit's random token. */
  qr: string;
}
