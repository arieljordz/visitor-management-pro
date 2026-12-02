import { z } from "zod";
import { email, idParams, listQuery } from "../utils/validators";

const visitorFields = z.object({
  firstname: z.string().trim().min(1, "First name is required").max(50),
  middlename: z.string().trim().max(50).optional(),
  lastname: z.string().trim().min(1, "Last name is required").max(50),
  email,
  phone: z.string().trim().min(1, "Phone number is required").max(20),
  address: z.string().trim().min(1, "Address is required").max(200),
  company: z.string().trim().max(100).optional(),
});

export const visitorSortColumns = ["createdAt", "fullname", "firstname", "lastname", "email", "phone", "company"] as const;

export const listVisitorsSchema = { query: listQuery([...visitorSortColumns]) };
export const visitorIdSchema = { params: idParams };
export const createVisitorSchema = { body: visitorFields };
export const updateVisitorSchema = { params: idParams, body: visitorFields.partial() };
