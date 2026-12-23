// lib/status.ts
// One colour per status, the same on every page. The badge always shows the label too.
import type { BadgeProps } from "@/components/ui/badge";
import type { AppointmentStatus } from "@/types/appointment.types";
import type { VisitStatus } from "@/types/visit.types";

type Variant = NonNullable<BadgeProps["variant"]>;

export const VISIT_STATUS_VARIANT: Record<VisitStatus, Variant> = {
  expected: "warning",
  checked_in: "success",
  checked_out: "secondary",
  no_show: "destructive",
  cancelled: "outline",
};

export const APPOINTMENT_STATUS_VARIANT: Record<AppointmentStatus, Variant> = {
  pending: "warning",
  approved: "success",
  declined: "destructive",
  cancelled: "outline",
};
