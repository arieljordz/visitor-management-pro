// schemas/visitor.schemas.ts
// Request rules for /api/visitors, reused for visitors entered while booking or walking in.
import { z } from "zod";
import { email, idParams, listQuery } from "../utils/validators";

// An empty string means "not given" on create and "clear it" on update (sent as null,
// which removes the stored value).
type Empty = undefined | null;

const optionalText = (max: number, empty: Empty) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v === "" ? empty : v));

const visitorFields = (empty: Empty) =>
  z.object({
    firstname: z.string().trim().min(1, "First name is required").max(50),
    middlename: optionalText(50, empty),
    lastname: z.string().trim().min(1, "Last name is required").max(50),
    email: z.union([email, z.literal("").transform(() => empty)]).optional(),
    phone: optionalText(20, empty),
    address: optionalText(200, empty),
    company: optionalText(100, empty),
  });

export const visitorSortColumns = ["createdAt", "fullname", "firstname", "lastname", "email", "phone", "company"] as const;

export const listVisitorsSchema = { query: listQuery([...visitorSortColumns]) };
export const visitorIdSchema = { params: idParams };
/** A new visitor's details (also accepted inline when booking an appointment). */
export const newVisitorBody = visitorFields(undefined);
export const createVisitorSchema = { body: newVisitorBody };
export const updateVisitorSchema = { params: idParams, body: visitorFields(null).partial() };
