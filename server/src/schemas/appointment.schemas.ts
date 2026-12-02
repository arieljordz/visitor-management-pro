import { z } from "zod";
import { idParams, listQuery, objectId } from "../utils/validators";

const status = z.enum(["pending", "approved", "declined"]);

export const appointmentSortColumns = [
  "createdAt",
  "visitDate",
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

export const createAppointmentSchema = {
  body: z.object({
    visitorId: objectId,
    hostId: objectId.optional(), // defaults to the current user
    purpose: z.string().trim().min(1, "Purpose is required").max(200),
    visitDate: z.coerce.date({ invalid_type_error: "Visit date is required" }),
  }),
};

// PUT /appointments/:id accepts only these fields; anything else is stripped.
export const updateAppointmentSchema = {
  params: idParams,
  body: z
    .object({
      visitorId: objectId,
      hostId: objectId,
      purpose: z.string().trim().min(1).max(200),
      visitDate: z.coerce.date(),
      status,
    })
    .partial(),
};
