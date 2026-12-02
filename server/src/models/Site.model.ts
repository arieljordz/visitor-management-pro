// models/Site.model.ts
import mongoose, { Document, Schema } from "mongoose";
import { BADGE_LABEL_SIZES, type ISite } from "../types/site.types";
import { isValidTimeZone } from "../utils/timezone";

export interface ISiteDocument extends Omit<ISite, "id">, Document {}

const siteSchema = new Schema<ISiteDocument>(
  {
    name: { type: String, required: [true, "Site name is required"], trim: true, maxlength: 100 },
    address: { type: String, trim: true, maxlength: 200 },
    timezone: {
      type: String,
      required: true,
      default: "UTC",
      validate: { validator: isValidTimeZone, message: "Unknown time zone" },
    },
    badgeLabelSize: { type: String, enum: BADGE_LABEL_SIZES, default: "4x3" },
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

export default mongoose.model<ISiteDocument>("Site", siteSchema);
