import { z } from "zod";
import { idParams, listQuery, objectId } from "../utils/validators";
import { APPOINTMENT_STATUSES } from "../utils/transitions";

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

export const listAppointmentsSchema = { query: listQuery([...appointmentSortColumns]) };
export const appointmentIdSchema = { params: idParams };

/** An ISO date-time; the client converts the site-local time to UTC before sending. */
const scheduledAt = z.coerce.date({
  required_error: "Scheduled time is required",
  invalid_type_error: "Scheduled time is required",
});

export const createAppointmentSchema = {
  body: z.object({
    visitorId: objectId,
    hostId: objectId.optional(), // defaults to the current user
    purpose: z.string().trim().min(1, "Purpose is required").max(200),
    scheduledAt,
  }),
};

// PUT /appointments/:id accepts only these fields; anything else is stripped.
// A status change must follow utils/transitions.ts (409 otherwise).
export const updateAppointmentSchema = {
  params: idParams,
  body: z
    .object({
      visitorId: objectId,
      hostId: objectId,
      purpose: z.string().trim().min(1).max(200),
      scheduledAt,
      status: z.enum(APPOINTMENT_STATUSES),
    })
    .partial(),
};
