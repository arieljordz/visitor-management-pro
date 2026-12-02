// services/visitor.service.ts
import Visitor, { IVisitorDocument } from "../models/Visitor.model";
import { AppError } from "../middleware/error.middleware";
import { buildPageMeta, escapeRegex } from "../utils/helpers";
import type { ListQuery } from "../utils/validators";

export type VisitorInput = {
  firstname: string;
  middlename?: string;
  lastname: string;
  email: string;
  phone: string;
  address: string;
  company?: string;
};

const searchFilter = (term?: string) => {
  if (!term) return {};
  const rx = { $regex: escapeRegex(term), $options: "i" };
  return {
    $or: [{ firstname: rx }, { lastname: rx }, { fullname: rx }, { email: rx }, { phone: rx }, { company: rx }],
  };
};

export const listVisitors = async (q: ListQuery) => {
  const filter = searchFilter(q.search ?? q.q);
  const [total, docs] = await Promise.all([
    Visitor.countDocuments(filter),
    Visitor.find(filter)
      .populate("hostId", "name email role")
      .sort({ [q.sortColumn]: q.sortOrder === "asc" ? 1 : -1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit),
  ]);
  return { items: docs.map((d) => d.toJSON()), meta: buildPageMeta(q.page, q.limit, total) };
};

export const getVisitor = async (id: string): Promise<IVisitorDocument> => {
  const visitor = await Visitor.findById(id).populate("hostId", "name email role");
  if (!visitor) throw new AppError("Visitor not found", 404);
  return visitor;
};

const assertEmailFree = async (email: string, exceptId?: string) => {
  const existing = await Visitor.findOne({ email, ...(exceptId ? { _id: { $ne: exceptId } } : {}) });
  if (existing) throw new AppError("Email already in use", 409, [{ field: "email", message: "Already in use" }]);
};

export const createVisitor = async (input: VisitorInput, hostId: string) => {
  // Email uniqueness is dropped in Phase 3 (find-or-create by email, then phone).
  await assertEmailFree(input.email);
  return Visitor.create({ ...input, hostId });
};

export const updateVisitor = async (id: string, input: Partial<VisitorInput>) => {
  if (input.email) await assertEmailFree(input.email, id);
  const visitor = await Visitor.findById(id);
  if (!visitor) throw new AppError("Visitor not found", 404);
  visitor.set(input);
  await visitor.save(); // save (not findByIdAndUpdate) so the fullname pre-save hook runs
  return visitor.populate("hostId", "name email role");
};

export const deleteVisitor = async (id: string) => {
  const visitor = await Visitor.findByIdAndDelete(id);
  if (!visitor) throw new AppError("Visitor not found", 404);
};

export const visitorStats = async () => {
  const [overview] = await Visitor.aggregate([
    {
      $group: {
        _id: null,
        totalVisitors: { $sum: 1 },
        companies: { $addToSet: "$company" },
        hosts: { $addToSet: "$hostId" },
      },
    },
    {
      $project: {
        _id: 0,
        totalVisitors: 1,
        totalCompanies: { $size: "$companies" },
        totalHosts: { $size: "$hosts" },
      },
    },
  ]);
  return { overview: overview ?? { totalVisitors: 0, totalCompanies: 0, totalHosts: 0 } };
};
