import type { Visitor } from "@/types/visitor.types";
import type { UserHost } from "@/types/user.types";

export type AppointmentStatus = "pending" | "approved" | "declined";

export interface Appointment {
  id: string;
  visitorId: Visitor;
  hostId?: UserHost;
  purpose: string;
  visitDate: string;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AppointmentFormData {
  visitorId: string;
  hostId?: string;
  purpose: string;
  visitDate: string;
  status?: AppointmentStatus;
}
