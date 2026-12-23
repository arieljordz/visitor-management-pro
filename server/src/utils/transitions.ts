// utils/transitions.ts
// Allowed status changes (docs/ARCHITECTURE.md §5). Services call assertTransition
// before changing a status, so an invalid change is a 409 and never reaches the database.
import { AppError } from "../middleware/error.middleware";

export const APPOINTMENT_STATUSES = ["pending", "approved", "declined", "cancelled"] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export const VISIT_STATUSES = ["expected", "checked_in", "checked_out", "no_show", "cancelled"] as const;
export type VisitStatus = (typeof VISIT_STATUSES)[number];

/** From each status, where an appointment may go next. */
export const APPOINTMENT_TRANSITIONS: Record<AppointmentStatus, readonly AppointmentStatus[]> = {
  pending: ["approved", "declined"],
  approved: ["cancelled"],
  declined: [],
  cancelled: [],
};

/** From each status, where a visit may go next. */
export const VISIT_TRANSITIONS: Record<VisitStatus, readonly VisitStatus[]> = {
  expected: ["checked_in", "no_show", "cancelled"],
  checked_in: ["checked_out"],
  checked_out: [],
  no_show: [],
  cancelled: [],
};

export const canTransition = <S extends string>(map: Record<S, readonly S[]>, from: S, to: S): boolean =>
  map[from]?.includes(to) ?? false;

/** Throws a 409 when the change is not allowed. */
export const assertTransition = <S extends string>(
  kind: "appointment" | "visit",
  map: Record<S, readonly S[]>,
  from: S,
  to: S,
): void => {
  if (canTransition(map, from, to)) return;
  const allowed = map[from]?.length ? map[from].join(", ") : "none";
  throw new AppError(`Cannot change ${kind} status from ${from} to ${to} (allowed: ${allowed})`, 409, [
    { field: "status", message: `Not allowed from ${from}` },
  ]);
};
