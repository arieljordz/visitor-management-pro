//types/appointment.types.ts
import { IUser } from "./user.types";
import { IVisitor } from "./visitor.types";
import type { AppointmentStatus } from "../utils/transitions";

export interface IAppointment {
  id: string;
  visitorId: string | IVisitor; // ObjectId or populated visitor
  hostId: string | IUser; // ObjectId or populated host
  createdBy: string | IUser;
  siteId: string;
  purpose: string;
  scheduledAt: Date;
  status: AppointmentStatus;
  decidedAt?: Date | null;
  decidedBy?: string | IUser | null;
  declineReason?: string;
  createdAt: Date;
  updatedAt: Date;
}
