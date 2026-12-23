// utils/validators.ts
// Shared zod building blocks for request schemas.
import { z } from "zod";
import { Types } from "mongoose";

export const objectId = z
  .string()
  .refine((v) => Types.ObjectId.isValid(v), { message: "Invalid id" });

export const idParams = z.object({ id: objectId });

/** Lowercased, so the same address always matches. */
export const email = z.string().trim().toLowerCase().email("Please provide a valid email address");

/** ?page=&limit=&search=&sortColumn=&sortOrder= with a per-resource sort whitelist. */
export const listQuery = <T extends [string, ...string[]]>(sortColumns: T) =>
  z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(10),
    search: z.string().trim().max(100).optional(),
    q: z.string().trim().max(100).optional(),
    sortColumn: z.enum(sortColumns).default(sortColumns[0]),
    sortOrder: z.enum(["asc", "desc"]).default("desc"),
  });

export type ListQuery<T extends string = string> = {
  page: number;
  limit: number;
  search?: string;
  q?: string;
  sortColumn: T;
  sortOrder: "asc" | "desc";
};
