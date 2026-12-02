// models/Visitor.model.ts
// A person who visits. Email is optional and not unique (the same person may be
// recorded twice, and walk-ins often give no email); see findOrCreateVisitor.
import mongoose, { Document, Schema } from "mongoose";
import { IVisitor } from "../types/visitor.types";

export interface IVisitorDocument extends Omit<IVisitor, "id" | "siteId">, Document {
  siteId: mongoose.Types.ObjectId;
}

const visitorSchema = new Schema<IVisitorDocument>(
  {
    firstname: {
      type: String,
      required: [true, "First name is required"],
      trim: true,
      maxlength: [50, "First name cannot exceed 50 characters"],
    },
    middlename: {
      type: String,
      trim: true,
      maxlength: [50, "Middle name cannot exceed 50 characters"],
    },
    lastname: {
      type: String,
      required: [true, "Last name is required"],
      trim: true,
      maxlength: [50, "Last name cannot exceed 50 characters"],
    },
    fullname: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      match: [/^\w+([.+-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,})+$/, "Please enter a valid email"],
    },
    phone: {
      type: String,
      trim: true,
      maxlength: [20, "Phone number cannot exceed 20 characters"],
    },
    address: {
      type: String,
      trim: true,
      maxlength: [200, "Address cannot exceed 200 characters"],
    },
    company: {
      type: String,
      trim: true,
      maxlength: [100, "Company cannot exceed 100 characters"],
    },
    siteId: {
      type: Schema.Types.ObjectId,
      ref: "Site",
      required: [true, "Site is required"],
    },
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

// Pre-save hook to auto-generate fullname
visitorSchema.pre<IVisitorDocument>("save", function (next) {
  const middleInitial = this.middlename ? `${this.middlename.charAt(0).toUpperCase()}.` : "";
  this.fullname = [this.firstname, middleInitial, this.lastname].filter(Boolean).join(" ");
  next();
});

// Indexes
visitorSchema.index({ siteId: 1, email: 1 });
visitorSchema.index({ siteId: 1, phone: 1 });
visitorSchema.index({ siteId: 1, createdAt: -1 });
visitorSchema.index({ fullname: "text", email: "text", company: "text" });

export default mongoose.model<IVisitorDocument>("Visitor", visitorSchema);
