// models/Appointment.model.ts
import mongoose, { Document, Schema } from "mongoose";
import { IAppointment } from "../types/appointment.types";
import { APPOINTMENT_STATUSES } from "../utils/transitions";

type Ref = mongoose.Types.ObjectId;

export interface IAppointmentDocument
  extends Omit<IAppointment, "id" | "visitorId" | "hostId" | "createdBy" | "siteId" | "decidedBy">,
    Document {
  visitorId: Ref;
  hostId: Ref;
  createdBy: Ref;
  siteId: Ref;
  decidedBy?: Ref | null;
}

const appointmentSchema = new Schema<IAppointmentDocument>(
  {
    visitorId: { type: Schema.Types.ObjectId, ref: "Visitor", required: [true, "Visitor is required"] },
    hostId: { type: Schema.Types.ObjectId, ref: "User", required: [true, "Host is required"] },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    siteId: { type: Schema.Types.ObjectId, ref: "Site", required: [true, "Site is required"] },
    purpose: {
      type: String,
      required: [true, "Purpose is required"],
      trim: true,
      maxlength: [200, "Purpose cannot exceed 200 characters"],
    },
    // A moment in UTC; the client shows it in the site's time zone.
    scheduledAt: { type: Date, required: [true, "Scheduled time is required"] },
    status: { type: String, enum: APPOINTMENT_STATUSES, default: "pending" },
    decidedAt: { type: Date, default: null },
    decidedBy: { type: Schema.Types.ObjectId, ref: "User", default: null },
    declineReason: { type: String, trim: true, maxlength: 300 },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        ret.id = String(ret._id);
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

// Indexes
appointmentSchema.index({ siteId: 1, scheduledAt: -1 });
appointmentSchema.index({ hostId: 1, scheduledAt: -1 });
appointmentSchema.index({ visitorId: 1, scheduledAt: -1 });
appointmentSchema.index({ siteId: 1, status: 1 });

export default mongoose.model<IAppointmentDocument>("Appointment", appointmentSchema);
