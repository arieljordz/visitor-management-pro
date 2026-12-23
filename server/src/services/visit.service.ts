// services/visit.service.ts
// Creating visits and changing their status. Routes arrive in Phases 4–5; this layer
// already enforces the transition rules so every caller goes through them.
import crypto from "crypto";
import { Types, type ClientSession } from "mongoose";
import Visit, { type IVisitDocument, type VisitType } from "../models/Visit.model";
import { AppError } from "../middleware/error.middleware";
import { VISIT_TRANSITIONS, assertTransition, type VisitStatus } from "../utils/transitions";

/** 144 random bits, URL-safe: unguessable and short enough for a small QR code. */
export const generateQrToken = (): string => crypto.randomBytes(18).toString("base64url");

const alreadyOnSite = () =>
  new AppError("This visitor is already checked in. Check them out first.", 409, [
    { field: "visitorId", message: "Already on site" },
  ]);

/** Turns a violation of the one-open-visit index into a 409; anything else is rethrown. */
const rethrow = (err: unknown): never => {
  const e = err as { code?: number; keyPattern?: Record<string, unknown> };
  throw e?.code === 11000 && e.keyPattern?.visitorId ? alreadyOnSite() : err;
};

export interface CreateVisitInput {
  visitorId: string;
  hostId: string;
  siteId: string;
  purpose: string;
  type: VisitType;
  appointmentId?: string;
  expectedAt?: Date;
  /** Who checked the visitor in; required for a walk-in, which starts checked in. */
  actorId?: string;
}

/** Creates an expected visit, or a walk-in that is checked in from the start. */
export const createVisit = async (input: CreateVisitInput, session?: ClientSession): Promise<IVisitDocument> => {
  const walkIn = input.type === "walk_in";
  if (walkIn && !input.actorId) throw new AppError("A walk-in needs the user who checks them in", 400);
  const now = new Date();

  const [visit] = await Visit.create(
    [
      {
        visitorId: input.visitorId,
        hostId: input.hostId,
        siteId: input.siteId,
        purpose: input.purpose,
        type: input.type,
        appointmentId: input.appointmentId ?? null,
        expectedAt: input.expectedAt ?? (walkIn ? now : null),
        status: walkIn ? "checked_in" : "expected",
        checkInAt: walkIn ? now : null,
        checkedInBy: walkIn ? input.actorId : null,
        qrToken: generateQrToken(),
      },
    ],
    { session },
  ).catch(rethrow);
  return visit;
};

export interface TransitionOptions {
  /** The user making the change (recorded as checkedInBy / checkedOutBy). */
  actorId?: string;
  /** Limit the lookup to one site. */
  siteId?: string | null;
  /** Set by the nightly job (Phase 6) when it closes a visit nobody checked out. */
  auto?: boolean;
  at?: Date;
  /** Makes the change part of the caller's transaction. */
  session?: ClientSession;
}

/**
 * Moves a visit to `to`, stamping the matching time and actor. The update is
 * conditional on the status read, so two receptionists racing on the same visit
 * cannot both succeed.
 */
export const transitionVisit = async (
  visitId: string,
  to: VisitStatus,
  opts: TransitionOptions = {},
): Promise<IVisitDocument> => {
  const filter: Record<string, unknown> = { _id: visitId };
  if (opts.siteId) filter.siteId = new Types.ObjectId(opts.siteId);

  const session = opts.session ?? null;
  const visit = await Visit.findOne(filter).session(session);
  if (!visit) throw new AppError("Visit not found", 404);
  assertTransition("visit", VISIT_TRANSITIONS, visit.status, to);

  const at = opts.at ?? new Date();
  const set: Record<string, unknown> = { status: to };
  if (to === "checked_in") Object.assign(set, { checkInAt: at, checkedInBy: opts.actorId ?? null });
  if (to === "checked_out") {
    Object.assign(set, { checkOutAt: at, checkedOutBy: opts.actorId ?? null, autoCheckedOut: !!opts.auto });
  }

  const updated = await Visit.findOneAndUpdate(
    { _id: visit._id, status: visit.status },
    { $set: set },
    { new: true, session },
  ).catch(rethrow);
  if (!updated) throw new AppError("The visit was changed by someone else; reload and try again", 409);
  return updated;
};
