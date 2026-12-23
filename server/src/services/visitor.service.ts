// services/visitor.service.ts
// Visitors belong to a site; every query is limited to the viewer's site.
import { Types } from "mongoose";
import Appointment from "../models/Appointment.model";
import Visit from "../models/Visit.model";
import Visitor, { IVisitorDocument } from "../models/Visitor.model";
import { AppError } from "../middleware/error.middleware";
import { buildPageMeta, escapeRegex } from "../utils/helpers";
import type { ListQuery } from "../utils/validators";

export type VisitorInput = {
  firstname: string;
  middlename?: string;
  lastname: string;
  email?: string;
  phone?: string;
  address?: string;
  company?: string;
};

const notFound = () => new AppError("Visitor not found", 404);

const searchFilter = (term?: string) => {
  if (!term) return {};
  const rx = { $regex: escapeRegex(term), $options: "i" };
  return {
    $or: [{ firstname: rx }, { lastname: rx }, { fullname: rx }, { email: rx }, { phone: rx }, { company: rx }],
  };
};

const inSite = (siteId: string) => ({ siteId: new Types.ObjectId(siteId) });

/** One page of the site's visitors, searched over name, email, phone and company. */
export const listVisitors = async (q: ListQuery, siteId: string) => {
  const filter = { ...inSite(siteId), ...searchFilter(q.search ?? q.q) };
  const [total, docs] = await Promise.all([
    Visitor.countDocuments(filter),
    Visitor.find(filter)
      .sort({ [q.sortColumn]: q.sortOrder === "asc" ? 1 : -1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit),
  ]);
  return { items: docs.map((d) => d.toJSON()), meta: buildPageMeta(q.page, q.limit, total) };
};

/** 404 when the visitor belongs to another site. */
export const getVisitor = async (id: string, siteId: string): Promise<IVisitorDocument> => {
  const visitor = await Visitor.findOne({ _id: id, ...inSite(siteId) });
  if (!visitor) throw notFound();
  return visitor;
};

/** Always adds a new record. Booking and walk-ins use `findOrCreateVisitor` instead. */
export const createVisitor = async (input: VisitorInput, siteId: string) => Visitor.create({ ...input, siteId });

/** A null field (an emptied input) removes the stored value. */
export type VisitorUpdate = { [K in keyof VisitorInput]?: VisitorInput[K] | null };

/** Changes only the fields given. */
export const updateVisitor = async (id: string, input: VisitorUpdate, siteId: string) => {
  const visitor = await getVisitor(id, siteId);
  for (const [key, value] of Object.entries(input)) visitor.set(key, value === null ? undefined : value);
  await visitor.save(); // save (not findByIdAndUpdate) so the fullname pre-save hook runs
  return visitor;
};

/** Only for a record added by mistake: anyone with bookings or visits stays, so reports keep their name. */
export const deleteVisitor = async (id: string, siteId: string) => {
  const visitor = await getVisitor(id, siteId);
  const [visit, appointment] = await Promise.all([
    Visit.exists({ visitorId: visitor._id }),
    Appointment.exists({ visitorId: visitor._id }),
  ]);
  if (visit || appointment) {
    throw new AppError("This visitor has appointments or visits on record and can't be deleted", 409);
  }
  await visitor.deleteOne();
};

/** Digits only, so "+63 917-000 0001" and "639170000001" match. */
export const normalizePhone = (phone?: string) => (phone ?? "").replace(/\D/g, "");

/**
 * Returns an existing visitor at the site that matches by email, then by phone;
 * otherwise creates one. A match only fills in fields the record is missing, so
 * a typo at the front desk never overwrites stored details. Used by
 * pre-registration (Phase 4) and walk-ins (Phase 5).
 */
export const findOrCreateVisitor = async (
  input: VisitorInput,
  siteId: string,
): Promise<{ visitor: IVisitorDocument; created: boolean }> => {
  const site = inSite(siteId);
  let match: IVisitorDocument | null = null;

  if (input.email) {
    match = await Visitor.findOne({ ...site, email: input.email.trim().toLowerCase() }).sort({ createdAt: 1 });
  }
  const digits = normalizePhone(input.phone);
  if (!match && digits.length >= 7) {
    // Phones are stored as typed; compare on digits. Narrow by the last 7 digits first.
    const candidates = await Visitor.find({
      ...site,
      phone: { $regex: digits.slice(-7).split("").join("\\D*") + "$" },
    }).sort({ createdAt: 1 });
    match = candidates.find((v) => normalizePhone(v.phone) === digits) ?? null;
  }

  if (!match) return { visitor: await Visitor.create({ ...input, siteId }), created: true };

  const missing = (Object.keys(input) as (keyof VisitorInput)[]).filter((k) => input[k] && !match![k]);
  if (missing.length) {
    missing.forEach((k) => match!.set(k, input[k]));
    await match.save();
  }
  return { visitor: match, created: false };
};

/** Counts for the Visitors page. "This week" is the last 7 days. */
export const visitorStats = async (siteId: string) => {
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  const [overview] = await Visitor.aggregate([
    { $match: inSite(siteId) },
    {
      $group: {
        _id: null,
        totalVisitors: { $sum: 1 },
        companies: { $addToSet: "$company" },
        newThisWeek: { $sum: { $cond: [{ $gte: ["$createdAt", weekAgo] }, 1, 0] } },
      },
    },
    {
      $project: {
        _id: 0,
        totalVisitors: 1,
        newThisWeek: 1,
        // $addToSet keeps null/"" for visitors without a company; don't count them.
        totalCompanies: {
          $size: { $filter: { input: "$companies", cond: { $and: [{ $ne: ["$$this", null] }, { $ne: ["$$this", ""] }] } } },
        },
      },
    },
  ]);
  return { overview: overview ?? { totalVisitors: 0, totalCompanies: 0, newThisWeek: 0 } };
};
