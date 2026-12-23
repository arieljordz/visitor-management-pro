// models/Visit.model.ts
// One physical visit. Created as "expected" when an appointment is approved (Phase 4)
// or directly as "checked_in" for a walk-in (Phase 5). Status changes go through
// services/visit.service.ts, which enforces utils/transitions.ts.
import mongoose, { Document, Schema, Types } from "mongoose";
import { toJSONWithId } from "../utils/toJSON";
import { VISIT_STATUSES, type VisitStatus } from "../utils/transitions";

export const VISIT_TYPES = ["pre_registered", "walk_in"] as const;
export type VisitType = (typeof VISIT_TYPES)[number];

export interface IVisitDocument extends Document {
  visitorId: Types.ObjectId;
  hostId: Types.ObjectId;
  appointmentId?: Types.ObjectId | null;
  siteId: Types.ObjectId;
  purpose: string;
  type: VisitType;
  status: VisitStatus;
  expectedAt?: Date | null;
  checkInAt?: Date | null;
  checkOutAt?: Date | null;
  checkedInBy?: Types.ObjectId | null;
  checkedOutBy?: Types.ObjectId | null;
  autoCheckedOut: boolean;
  /** Random and unguessable; the only thing a visitor's QR code encodes. */
  qrToken: string;
  createdAt: Date;
  updatedAt: Date;
}

const ref = (model: string, required = false) => ({
  type: Schema.Types.ObjectId,
  ref: model,
  ...(required ? { required: [true, `${model} is required`] as [boolean, string] } : { default: null }),
});

const visitSchema = new Schema<IVisitDocument>(
  {
    visitorId: ref("Visitor", true),
    hostId: ref("User", true),
    appointmentId: ref("Appointment"),
    siteId: ref("Site", true),
    purpose: { type: String, required: [true, "Purpose is required"], trim: true, maxlength: 200 },
    type: { type: String, enum: VISIT_TYPES, required: true },
    status: { type: String, enum: VISIT_STATUSES, required: true, default: "expected" },
    expectedAt: { type: Date, default: null },
    checkInAt: { type: Date, default: null },
    checkOutAt: { type: Date, default: null },
    checkedInBy: ref("User"),
    checkedOutBy: ref("User"),
    autoCheckedOut: { type: Boolean, default: false },
    qrToken: { type: String, required: true, unique: true },
  },
  {
    timestamps: true,
    toJSON: toJSONWithId(),
  },
);

// One person can be on site only once. The database enforces it, so two check-ins at the
// same moment cannot both succeed; visit.service turns the duplicate into a 409.
visitSchema.index(
  { siteId: 1, visitorId: 1 },
  { name: "one_open_visit_per_visitor", unique: true, partialFilterExpression: { status: "checked_in" } },
);
// Expected today, on site now, dashboard counts and the hourly job.
visitSchema.index({ siteId: 1, status: 1, expectedAt: 1 });
// Has this visitor ever been here? (before deleting a visitor)
visitSchema.index({ visitorId: 1 });
visitSchema.index({ siteId: 1, checkInAt: -1 });
visitSchema.index({ hostId: 1, expectedAt: 1 });
visitSchema.index({ appointmentId: 1 }, { sparse: true });

export default mongoose.model<IVisitDocument>("Visit", visitSchema);
