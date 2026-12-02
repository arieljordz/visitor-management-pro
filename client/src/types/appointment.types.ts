import type { Visitor } from "@/types/visitor.types";
import type { UserHost } from "@/types/user.types";

export const APPOINTMENT_STATUSES = ["pending", "approved", "declined", "cancelled"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const APPOINTMENT_STATUS_LABELS: Record<AppointmentStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
};

/** Mirrors server/src/utils/transitions.ts: where each status may go next. */
export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  pending: ["approved", "declined"],
  approved: ["cancelled"],
  declined: [],
  cancelled: [],
};

export interface Appointment {
  id: string;
  visitorId: Visitor;
  hostId?: UserHost;
  createdBy?: string;
  siteId: string;
  purpose: string;
  /** ISO date-time in UTC. */
  scheduledAt: string;
  status: AppointmentStatus;
  decidedAt?: string | null;
  decidedBy?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentFormData {
  visitorId: string;
  hostId?: string;
  purpose: string;
  /** ISO date-time in UTC. */
  scheduledAt: string;
  status?: AppointmentStatus;
}
