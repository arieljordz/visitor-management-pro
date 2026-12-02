import { z } from "zod";
import { email, idParams, listQuery } from "../utils/validators";

/** Optional text: trimmed, and an empty string counts as "not given". */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

const visitorFields = z.object({
  firstname: z.string().trim().min(1, "First name is required").max(50),
  middlename: optionalText(50),
  lastname: z.string().trim().min(1, "Last name is required").max(50),
  email: z.union([email, z.literal("").transform(() => undefined)]).optional(),
  phone: optionalText(20),
  address: optionalText(200),
  company: optionalText(100),
});

export const visitorSortColumns = ["createdAt", "fullname", "firstname", "lastname", "email", "phone", "company"] as const;

export const listVisitorsSchema = { query: listQuery([...visitorSortColumns]) };
export const visitorIdSchema = { params: idParams };
export const createVisitorSchema = { body: visitorFields };
export const updateVisitorSchema = { params: idParams, body: visitorFields.partial() };
