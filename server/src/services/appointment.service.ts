// services/appointment.service.ts
import { PipelineStage, Types, type ClientSession } from "mongoose";
import Appointment from "../models/Appointment.model";
import Site from "../models/Site.model";
import Visitor from "../models/Visitor.model";
import User from "../models/User.model";
import { AppError } from "../middleware/error.middleware";
import { buildPageMeta, escapeRegex } from "../utils/helpers";
import { formatInZone, startOfDayInZone } from "../utils/timezone";
import { inTransaction } from "../utils/transaction";
import { APPOINTMENT_TRANSITIONS, assertTransition, type AppointmentStatus } from "../utils/transitions";
import type { ListQuery } from "../utils/validators";
import type { AppointmentSortColumn } from "../schemas/appointment.schemas";
import type { AuthUser } from "../types/auth.types";
import { requireSiteId } from "./site.service";
import Visit from "../models/Visit.model";
import { findOrCreateVisitor, type VisitorInput } from "./visitor.service";
import { createVisit, transitionVisit } from "./visit.service";
import {
  notify,
  sendAppointmentDeclined,
  sendAppointmentRequest,
  sendVisitCancelled,
  sendVisitInvitation,
} from "./appointmentNotifications";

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
export type AppointmentListQuery = ListQuery<AppointmentSortColumn> & {
  status?: AppointmentStatus;
  hostId?: string;
};

export const listAppointments = async (q: AppointmentListQuery, viewer: AuthUser) => {
  const term = q.search ?? q.q;
  const filters = {
    ...(q.status ? { status: q.status } : {}),
    ...(q.hostId ? { hostId: new Types.ObjectId(q.hostId) } : {}),
  };
  const pipeline: PipelineStage[] = [
    // Scope last, so a host's own-appointments rule wins over a hostId filter.
    { $match: { ...filters, ...scopeFilter(viewer) } },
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
  visitorId?: string;
  /** A new visitor's details instead of visitorId; matched by email, then phone. */
  visitor?: VisitorInput;
  hostId?: string;
  purpose: string;
  scheduledAt: Date;
}

const changedByOther = () => new AppError("The appointment was changed by someone else; reload and try again", 409);

/** Earlier today is allowed (a late booking for someone about to arrive); earlier days are not. */
const isPastDay = (date: Date, timezone: string) => date < startOfDayInZone(new Date(), timezone);

const siteTimezone = async (siteId: string) => (await Site.findById(siteId).select("timezone"))?.timezone ?? "UTC";

const assertNotPastDay = async (scheduledAt: Date, siteId: string) => {
  if (!isPastDay(scheduledAt, await siteTimezone(siteId))) return;
  throw new AppError("The date has already passed. Choose today or a later day.", 400, [
    { field: "scheduledAt", message: "Choose today or a later day" },
  ]);
};

const findScoped = async (id: string, viewer: AuthUser, session: ClientSession | null = null) => {
  const appointment = await Appointment.findOne({ _id: id, ...scopeFilter(viewer) }).session(session);
  if (!appointment) throw notFound();
  return appointment;
};

/** The visit an approved appointment stands for. Always in the transaction that approves it. */
const createExpectedVisit = (appointment: InstanceType<typeof Appointment>, session: ClientSession) =>
  createVisit(
    {
      visitorId: String(appointment.visitorId),
      hostId: String(appointment.hostId),
      siteId: String(appointment.siteId),
      purpose: appointment.purpose,
      type: "pre_registered",
      appointmentId: String(appointment._id),
      expectedAt: appointment.scheduledAt,
    },
    session,
  );

const invite = (visitId: unknown) => void notify("visitInvitation", () => sendVisitInvitation(String(visitId)));

/**
 * Booking for yourself is approved at once: nobody else has to agree.
 * Booking for another host waits for that host, who gets an email.
 */
export const createAppointment = async (input: CreateAppointmentInput, viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  // Hosts can only book for themselves; others pick a host (default: themselves).
  const hostId = viewer.role === "host" ? viewer.id : (input.hostId ?? viewer.id);
  await assertNotPastDay(input.scheduledAt, siteId);
  await assertRefsExist(siteId, input.visitorId, hostId);
  const visitorId = input.visitor
    ? String((await findOrCreateVisitor(input.visitor, siteId)).visitor._id)
    : input.visitorId!;

  const selfBooked = hostId === viewer.id;
  const { created, visit } = await inTransaction(async (session) => {
    const [created] = await Appointment.create(
      [
        {
          visitorId,
          hostId,
          siteId,
          createdBy: viewer.id,
          purpose: input.purpose,
          scheduledAt: input.scheduledAt,
          status: selfBooked ? "approved" : "pending",
          ...(selfBooked ? { decidedAt: new Date(), decidedBy: viewer.id } : {}),
        },
      ],
      { session },
    );
    return { created, visit: selfBooked ? await createExpectedVisit(created, session) : null };
  });

  if (visit) invite(visit._id);
  else void notify("appointmentRequest", () => sendAppointmentRequest(created.id));
  return getAppointment(created.id, viewer);
};

export type UpdateAppointmentInput = Partial<Pick<CreateAppointmentInput, "visitorId" | "hostId" | "purpose" | "scheduledAt">>;

/**
 * Only the whitelisted fields from updateAppointmentSchema reach this function.
 * Status changes go through approve / decline / cancel.
 */
export const updateAppointment = async (id: string, input: UpdateAppointmentInput, viewer: AuthUser) => {
  if (viewer.role === "host" && input.hostId && input.hostId !== viewer.id) {
    throw new AppError("Hosts cannot reassign an appointment to another host", 403);
  }
  const current = await findScoped(id, viewer);
  if (current.status === "declined" || current.status === "cancelled") {
    throw new AppError(`A ${current.status} appointment can no longer be edited`, 409);
  }
  const changed = (Object.keys(input) as (keyof UpdateAppointmentInput)[]).filter((k) => {
    const next = input[k];
    if (next === undefined) return false;
    const prev = current[k];
    return next instanceof Date ? next.getTime() !== (prev as Date)?.getTime() : String(next) !== String(prev);
  });
  if (current.status === "approved" && changed.includes("hostId")) {
    // The new host never agreed to it.
    throw new AppError("An approved appointment cannot change host; cancel it and book a new one", 409, [
      { field: "hostId", message: "Cancel and book a new appointment to change the host" },
    ]);
  }
  // Only a new date is checked, so an overdue appointment's purpose can still be corrected.
  if (changed.includes("scheduledAt")) await assertNotPastDay(input.scheduledAt!, String(current.siteId));
  await assertRefsExist(String(current.siteId), input.visitorId, input.hostId);

  const visit = await inTransaction(async (session) => {
    // Conditional on the status read, so a concurrent approve or cancel cannot be overwritten.
    const updated = await Appointment.findOneAndUpdate(
      { _id: id, ...scopeFilter(viewer), status: current.status },
      { $set: input },
      { new: true, runValidators: true, session },
    );
    if (!updated) throw changedByOther();
    if (updated.status !== "approved" || !changed.length) return null;
    // Keep the expected visit in step.
    return Visit.findOneAndUpdate(
      { appointmentId: updated._id, status: "expected" },
      { $set: { visitorId: updated.visitorId, purpose: updated.purpose, expectedAt: updated.scheduledAt } },
      { new: true, session },
    );
  });
  if (visit && (changed.includes("scheduledAt") || changed.includes("visitorId"))) invite(visit._id);
  return getAppointment(id, viewer);
};

/** Moves an appointment to `to` if the rules allow it and nobody changed it meanwhile. */
const changeStatus = async (
  id: string,
  to: AppointmentStatus,
  viewer: AuthUser,
  extra: Record<string, unknown> = {},
  session: ClientSession | null = null,
) => {
  const current = await findScoped(id, viewer, session);
  assertTransition("appointment", APPOINTMENT_TRANSITIONS, current.status, to);
  const updated = await Appointment.findOneAndUpdate(
    { _id: current._id, status: current.status },
    { $set: { status: to, ...extra } },
    { new: true, session },
  );
  if (!updated) throw changedByOther();
  return updated;
};

/**
 * Host (own) or admin. Creates the expected visit and emails the visitor their QR.
 * Refused once the day has passed: the visit would only turn into a no-show.
 */
export const approveAppointment = async (id: string, viewer: AuthUser) => {
  const timezone = await siteTimezone(requireSiteId(viewer));
  const visit = await inTransaction(async (session) => {
    const updated = await changeStatus(id, "approved", viewer, { decidedAt: new Date(), decidedBy: viewer.id }, session);
    if (isPastDay(updated.scheduledAt, timezone)) {
      throw new AppError(
        `This request was for ${formatInZone(updated.scheduledAt, timezone)}, which has passed. Change the date or decline it.`,
        409,
        [{ field: "scheduledAt", message: "The date has passed" }],
      );
    }
    return createExpectedVisit(updated, session);
  });
  invite(visit._id);
  return getAppointment(id, viewer);
};

/** Host (own) or admin. Tells whoever booked it, with the reason if one was given. */
export const declineAppointment = async (id: string, viewer: AuthUser, reason?: string) => {
  await changeStatus(id, "declined", viewer, {
    decidedAt: new Date(),
    decidedBy: viewer.id,
    ...(reason ? { declineReason: reason } : {}),
  });
  void notify("appointmentDeclined", () => sendAppointmentDeclined(id, reason));
  return getAppointment(id, viewer);
};

/** Host (own) or admin. Also cancels the expected visit and tells the visitor; refused once they have arrived. */
export const cancelAppointment = async (id: string, viewer: AuthUser) => {
  const cancelledVisitId = await inTransaction(async (session) => {
    const current = await findScoped(id, viewer, session);
    const visit = await Visit.findOne({ appointmentId: current._id }).session(session);
    if (visit && visit.status !== "expected" && visit.status !== "cancelled") {
      throw new AppError(`The visit is already ${visit.status.replace("_", " ")}, so it can't be cancelled`, 409, [
        { field: "status", message: `Visit is ${visit.status}` },
      ]);
    }
    await changeStatus(id, "cancelled", viewer, {}, session);
    if (visit?.status !== "expected") return null;
    await transitionVisit(String(visit._id), "cancelled", { actorId: viewer.id, session });
    return String(visit._id);
  });
  if (cancelledVisitId) void notify("visitCancelled", () => sendVisitCancelled(cancelledVisitId));
  return getAppointment(id, viewer);
};

/** Admin clean-up. A check-in at the same moment makes the transaction retry, and then refuse. */
export const deleteAppointment = async (id: string, viewer: AuthUser) =>
  inTransaction(async (session) => {
    const current = await findScoped(id, viewer, session);
    // A visit with history belongs in the reports; only an untouched one goes with the appointment.
    const recorded = await Visit.findOne({
      appointmentId: current._id,
      status: { $nin: ["expected", "cancelled"] },
    }).session(session);
    if (recorded) throw new AppError("This appointment has a recorded visit and can't be deleted", 409);
    await Visit.deleteMany({ appointmentId: current._id }, { session });
    await Appointment.deleteOne({ _id: current._id }, { session });
  });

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
