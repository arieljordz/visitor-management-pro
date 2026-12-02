// services/appointment.service.ts
import { PipelineStage, Types } from "mongoose";
import Appointment from "../models/Appointment.model";
import Visitor from "../models/Visitor.model";
import User from "../models/User.model";
import { AppError } from "../middleware/error.middleware";
import { buildPageMeta, escapeRegex } from "../utils/helpers";
import { APPOINTMENT_TRANSITIONS, assertTransition, type AppointmentStatus } from "../utils/transitions";
import type { ListQuery } from "../utils/validators";
import type { AppointmentSortColumn } from "../schemas/appointment.schemas";
import type { AuthUser } from "../types/auth.types";
import { requireSiteId } from "./site.service";

const notFound = () => new AppError("Appointment not found", 404);

/** The viewer's site, and for hosts only their own appointments. */
const scopeFilter = (viewer: AuthUser) => ({
  siteId: new Types.ObjectId(requireSiteId(viewer)),
  ...(viewer.role === "host" ? { hostId: new Types.ObjectId(viewer.id) } : {}),
});

const VISITOR_FIELDS = "firstname lastname fullname email phone company address";

const sortField: Record<AppointmentSortColumn, string> = {
  createdAt: "createdAt",
  scheduledAt: "scheduledAt",
  purpose: "purpose",
  status: "status",
  visitor: "visitor.fullname",
  visitorEmail: "visitor.email",
  visitorPhone: "visitor.phone",
  visitorCompany: "visitor.company",
  host: "host.name",
};

/* eslint-disable @typescript-eslint/no-explicit-any */
const stripMongo = ({ _id, __v, ...rest }: any) => rest;

// Shape an aggregated row like a populated document: visitorId / hostId hold the objects.
const toAppointmentDto = (row: any) => {
  const { _id, __v, visitor, host, ...rest } = row;
  return {
    ...rest,
    id: String(_id),
    visitorId: visitor ? { ...stripMongo(visitor), id: String(visitor._id) } : rest.visitorId,
    hostId: host ? { id: String(host._id), name: host.name, email: host.email } : rest.hostId,
  };
};
/* eslint-enable @typescript-eslint/no-explicit-any */

/**
 * Lists appointments with search over the referenced visitor and host.
 * A plain find() cannot filter on "visitorId.fullname" because the refs are not
 * populated at query time, so this joins with $lookup first and then matches.
 */
export const listAppointments = async (q: ListQuery<AppointmentSortColumn>, viewer: AuthUser) => {
  const term = q.search ?? q.q;
  const pipeline: PipelineStage[] = [
    { $match: scopeFilter(viewer) },
    { $lookup: { from: Visitor.collection.name, localField: "visitorId", foreignField: "_id", as: "visitor" } },
    { $unwind: { path: "$visitor", preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: User.collection.name,
        localField: "hostId",
        foreignField: "_id",
        as: "host",
        pipeline: [{ $project: { name: 1, email: 1 } }],
      },
    },
    { $unwind: { path: "$host", preserveNullAndEmptyArrays: true } },
  ];

  if (term) {
    const rx = { $regex: escapeRegex(term), $options: "i" };
    pipeline.push({
      $match: {
        $or: [
          { "visitor.firstname": rx },
          { "visitor.lastname": rx },
          { "visitor.fullname": rx },
          { "visitor.email": rx },
          { "visitor.phone": rx },
          { "visitor.company": rx },
          { "host.name": rx },
          { purpose: rx },
        ],
      },
    });
  }

  pipeline.push({
    $facet: {
      items: [
        { $sort: { [sortField[q.sortColumn]]: q.sortOrder === "asc" ? 1 : -1, _id: 1 } },
        { $skip: (q.page - 1) * q.limit },
        { $limit: q.limit },
      ],
      total: [{ $count: "count" }],
    },
  });

  const [result] = await Appointment.aggregate(pipeline);
  const items = (result?.items ?? []).map(toAppointmentDto);
  const total: number = result?.total?.[0]?.count ?? 0;
  return { items, meta: buildPageMeta(q.page, q.limit, total) };
};

export const getAppointment = async (id: string, viewer: AuthUser) => {
  const appointment = await Appointment.findOne({ _id: id, ...scopeFilter(viewer) })
    .populate("visitorId", VISITOR_FIELDS)
    .populate("hostId", "name email");
  if (!appointment) throw notFound();
  return appointment;
};

/** Visitor and host must exist at the same site; the host must be an active account. */
const assertRefsExist = async (siteId: string, visitorId?: string, hostId?: string) => {
  if (visitorId && !(await Visitor.exists({ _id: visitorId, siteId }))) {
    throw new AppError("Visitor not found", 400, [{ field: "visitorId", message: "Visitor not found" }]);
  }
  if (hostId && !(await User.exists({ _id: hostId, siteId, isActive: true }))) {
    throw new AppError("Host not found", 400, [{ field: "hostId", message: "Host not found" }]);
  }
};

export interface CreateAppointmentInput {
  visitorId: string;
  hostId?: string;
  purpose: string;
  scheduledAt: Date;
}

export const createAppointment = async (input: CreateAppointmentInput, viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  // Hosts can only book for themselves; others pick a host (default: themselves).
  const hostId = viewer.role === "host" ? viewer.id : (input.hostId ?? viewer.id);
  await assertRefsExist(siteId, input.visitorId, hostId);
  // Phase 4 auto-approves a host's own booking and notifies the host otherwise.
  const created = await Appointment.create({ ...input, hostId, siteId, createdBy: viewer.id, status: "pending" });
  return getAppointment(created.id, viewer);
};

export type UpdateAppointmentInput = Partial<CreateAppointmentInput & { status: AppointmentStatus }>;

const CLOSED: readonly AppointmentStatus[] = ["declined", "cancelled"];

/** Only the whitelisted fields from updateAppointmentSchema reach this function. */
export const updateAppointment = async (id: string, input: UpdateAppointmentInput, viewer: AuthUser) => {
  if (viewer.role === "host" && input.hostId && input.hostId !== viewer.id) {
    throw new AppError("Hosts cannot reassign an appointment to another host", 403);
  }
  const scope = scopeFilter(viewer);
  const current = await Appointment.findOne({ _id: id, ...scope });
  if (!current) throw notFound();

  const { status, ...fields } = input;
  const statusChange = status !== undefined && status !== current.status;
  if (CLOSED.includes(current.status) && Object.keys(fields).length > 0) {
    throw new AppError(`A ${current.status} appointment can no longer be edited`, 409);
  }
  if (statusChange) assertTransition("appointment", APPOINTMENT_TRANSITIONS, current.status, status);
  await assertRefsExist(String(current.siteId), fields.visitorId, fields.hostId);

  const set: Record<string, unknown> = { ...fields };
  if (statusChange) {
    set.status = status;
    if (status === "approved" || status === "declined") Object.assign(set, { decidedAt: new Date(), decidedBy: viewer.id });
  }
  // Conditional on the status read, so two people deciding at once cannot both win.
  const updated = await Appointment.findOneAndUpdate(
    { _id: id, ...scope, status: current.status },
    { $set: set },
    { new: true, runValidators: true },
  );
  if (!updated) throw new AppError("The appointment was changed by someone else; reload and try again", 409);
  return getAppointment(id, viewer);
};

export const deleteAppointment = async (id: string, viewer: AuthUser) => {
  const appointment = await Appointment.findOneAndDelete({ _id: id, ...scopeFilter(viewer) });
  if (!appointment) throw notFound();
};

export const appointmentStats = async (viewer: AuthUser) => {
  const count = (s: AppointmentStatus) => ({ $sum: { $cond: [{ $eq: ["$status", s] }, 1, 0] } });
  const [overview] = await Appointment.aggregate([
    { $match: scopeFilter(viewer) },
    {
      $group: {
        _id: null,
        totalAppointments: { $sum: 1 },
        pending: count("pending"),
        approved: count("approved"),
        declined: count("declined"),
        cancelled: count("cancelled"),
      },
    },
    { $project: { _id: 0 } },
  ]);
  return {
    overview: overview ?? { totalAppointments: 0, pending: 0, approved: 0, declined: 0, cancelled: 0 },
  };
};
