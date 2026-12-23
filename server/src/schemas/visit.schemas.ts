// schemas/visit.schemas.ts
// Request rules for /api/visits: front desk and history.
import { z } from "zod";
import { idParams, listQuery, objectId } from "../utils/validators";
import { VISIT_STATUSES } from "../utils/transitions";
import { newVisitorBody } from "./visitor.schemas";

export const visitIdSchema = { params: idParams };

// POST, not GET: q is a QR token or a person's name, and neither belongs in a URL
// (access logs keep URLs).
export const lookupSchema = {
  body: z.object({ q: z.string().trim().min(1, "Type a name or scan a code").max(200) }),
};

export const walkInSchema = {
  body: z
    .object({
      // Either an existing visitor, or a new one's details (matched by email, then phone).
      visitorId: objectId.optional(),
      visitor: newVisitorBody.optional(),
      hostId: objectId,
      purpose: z.string().trim().min(1, "Purpose is required").max(200),
    })
    .refine((b) => !!b.visitorId !== !!b.visitor, {
      message: "Choose a visitor or enter a new one",
      path: ["visitorId"],
    }),
};

// ---------------------------------------------------------------- reports

export const visitSortColumns = ["date", "visitor", "company", "host", "status", "checkInAt", "checkOutAt"] as const;
export type VisitSortColumn = (typeof visitSortColumns)[number];

/** A site-local calendar date, "2026-12-03". */
const localDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD")
  .refine((v) => !Number.isNaN(Date.parse(v)), "Not a real date");

const visitFilters = {
  from: localDate.optional(),
  to: localDate.optional(),
  hostId: objectId.optional(),
  status: z.enum(VISIT_STATUSES).optional(),
};
const fromBeforeTo = (q: { from?: string; to?: string }) => !q.from || !q.to || q.from <= q.to;
const fromBeforeToIssue = { message: "The start date is after the end date", path: ["to"] };

export const listVisitsSchema = {
  query: listQuery([...visitSortColumns]).extend(visitFilters).refine(fromBeforeTo, fromBeforeToIssue),
};

/** The export takes the list's filters and sort, without paging. */
export const exportVisitsSchema = {
  query: listQuery([...visitSortColumns])
    .omit({ page: true, limit: true })
    .extend(visitFilters)
    .refine(fromBeforeTo, fromBeforeToIssue),
};
