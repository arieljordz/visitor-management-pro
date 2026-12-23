// schemas/appointment.schemas.ts
// Request rules for /api/appointments.
import { z } from "zod";
import { idParams, listQuery, objectId } from "../utils/validators";
import { APPOINTMENT_STATUSES } from "../utils/transitions";
import { newVisitorBody } from "./visitor.schemas";

export const appointmentSortColumns = [
  "createdAt",
  "scheduledAt",
  "purpose",
  "status",
  "visitor",
  "visitorEmail",
  "visitorPhone",
  "visitorCompany",
  "host",
] as const;
export type AppointmentSortColumn = (typeof appointmentSortColumns)[number];

export const listAppointmentsSchema = {
  query: listQuery([...appointmentSortColumns]).extend({
    status: z.enum(APPOINTMENT_STATUSES).optional(),
    hostId: objectId.optional(),
  }),
};
export const appointmentIdSchema = { params: idParams };

/** An ISO date-time; the client converts the site-local time to UTC before sending. */
const scheduledAt = z.coerce.date({
  required_error: "Scheduled time is required",
  invalid_type_error: "Scheduled time is required",
});

const purpose = z.string().trim().min(1, "Purpose is required").max(200);

export const createAppointmentSchema = {
  body: z
    .object({
      // Either an existing visitor, or a new one's details (matched by email, then phone).
      visitorId: objectId.optional(),
      visitor: newVisitorBody.optional(),
      hostId: objectId.optional(), // defaults to the current user
      purpose,
      scheduledAt,
    })
    .refine((b) => !!b.visitorId !== !!b.visitor, {
      message: "Choose a visitor or enter a new one",
      path: ["visitorId"],
    }),
};

// PUT /appointments/:id accepts only these fields; anything else is stripped.
// Status changes use the approve / decline / cancel endpoints.
export const updateAppointmentSchema = {
  params: idParams,
  body: z.object({ visitorId: objectId, hostId: objectId, purpose, scheduledAt }).partial(),
};

export const declineAppointmentSchema = {
  params: idParams,
  body: z.object({ reason: z.string().trim().max(300).optional() }).default({}),
};
