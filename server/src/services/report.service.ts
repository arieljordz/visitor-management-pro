// services/report.service.ts
// Visit history for /reports: one set of filters shared by the paged list and the CSV
// export, so the file always matches what the table shows. Dates are site-local days.
import { Types } from "mongoose";
import Visit from "../models/Visit.model";
import { buildPageMeta, visitorName } from "../utils/helpers";
import { findWithPeople, pageWithPeople, type PeopleListOptions, type PeopleRow } from "../utils/personLookups";
import { dayRangeInZone, formatLocalStamp, localDateKey, localDateToUtc } from "../utils/timezone";
import type { VisitStatus } from "../utils/transitions";
import type { VisitSortColumn } from "../schemas/visit.schemas";
import type { AuthUser } from "../types/auth.types";
import { requireSiteId, siteTimezone } from "./site.service";

export interface VisitFilters {
  /** Site-local dates, inclusive: "2026-12-01". */
  from?: string;
  to?: string;
  hostId?: string;
  status?: VisitStatus;
  /** Visitor name, email, phone or company, host name or purpose. */
  q?: string;
  sortColumn: VisitSortColumn;
  sortOrder: "asc" | "desc";
}

export interface VisitListQuery extends VisitFilters {
  page: number;
  limit: number;
}

const sortField: Record<VisitSortColumn, string> = {
  date: "visitDate",
  visitor: "visitor.fullname",
  company: "visitor.company",
  host: "host.name",
  status: "status",
  checkInAt: "checkInAt",
  checkOutAt: "checkOutAt",
};

/** A visit's date: when they arrived, else when they were expected. */
const VISIT_DATE = { $ifNull: ["$checkInAt", { $ifNull: ["$expectedAt", "$createdAt"] }] };

/** The same rule written as conditions on stored fields, so the date filter can use an index. */
const visitDateIn = (range: Record<string, Date>) => ({
  $or: [
    { checkInAt: range },
    { checkInAt: null, expectedAt: range },
    { checkInAt: null, expectedAt: null, createdAt: range },
  ],
});

/** The filters and order the list and the export share; each adds its own paging. */
const historyOptions = (
  f: VisitFilters,
  viewer: AuthUser,
  siteId: string,
  timezone: string,
): Omit<PeopleListOptions, "limit"> => {
  // Hosts only ever see their own visitors, whatever hostId they ask for.
  const hostId = viewer.role === "host" ? viewer.id : f.hostId;
  const range: Record<string, Date> = {};
  if (f.from) range.$gte = localDateToUtc(f.from, timezone);
  if (f.to) range.$lt = dayRangeInZone(localDateToUtc(f.to, timezone), timezone).end;
  return {
    match: {
      siteId: new Types.ObjectId(siteId),
      ...(hostId ? { hostId: new Types.ObjectId(hostId) } : {}),
      ...(f.status ? { status: f.status } : {}),
      ...(f.from || f.to ? visitDateIn(range) : {}),
    },
    addFields: { visitDate: VISIT_DATE },
    term: f.q,
    sortBy: sortField[f.sortColumn],
    sortOrder: f.sortOrder,
  };
};

/** Same shape as the front-desk visits: visitorId / hostId hold the objects. */
const toVisitDto = (row: PeopleRow) => {
  const { _id, __v, visitor, host, qrToken, ...rest } = row;
  void __v;
  void qrToken; // never leaves the server in a report
  return {
    ...rest,
    id: String(_id),
    visitorId: visitor
      ? {
          id: String(visitor._id),
          firstname: visitor.firstname,
          lastname: visitor.lastname,
          fullname: visitor.fullname,
          email: visitor.email,
          phone: visitor.phone,
          company: visitor.company,
        }
      : null,
    hostId: host ? { id: String(host._id), name: host.name, email: host.email } : null,
  };
};

/** One page of the visit history. Never includes QR tokens. */
export const listVisits = async (q: VisitListQuery, viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  const timezone = await siteTimezone(siteId);
  const { rows, total } = await pageWithPeople(Visit, {
    ...historyOptions(q, viewer, siteId, timezone),
    skip: (q.page - 1) * q.limit,
    limit: q.limit,
  });
  return { items: rows.map(toVisitDto), meta: buildPageMeta(q.page, q.limit, total) };
};

// ---------------------------------------------------------------- CSV

/** More than a year of a busy front desk; beyond that, narrow the dates. */
export const CSV_MAX_ROWS = 50_000;

/** UTF-8 byte-order mark: tells Excel the file is UTF-8. */
const BOM = String.fromCharCode(0xfeff);

export const CSV_COLUMNS = [
  "Date",
  "Visitor",
  "Company",
  "Email",
  "Phone",
  "Host",
  "Purpose",
  "Type",
  "Status",
  "Expected",
  "Checked in",
  "Checked out",
  "Minutes on site",
  "Auto check-out",
] as const;

const STATUS_LABEL: Record<VisitStatus, string> = {
  expected: "Expected",
  checked_in: "On site",
  checked_out: "Checked out",
  no_show: "No-show",
  cancelled: "Cancelled",
};

/**
 * One CSV cell. Quotes when needed, and defuses values a spreadsheet would run as a
 * formula (a visitor named "=HYPERLINK(...)" must stay text).
 */
export const csvCell = (value: unknown): string => {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]|^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const toCsvRow = (row: PeopleRow, timezone: string): string[] => {
  const stamp = (d?: Date | null) => (d ? formatLocalStamp(new Date(d), timezone) : "");
  const v = row.visitor ?? {};
  const minutes =
    row.checkInAt && row.checkOutAt
      ? Math.round((new Date(row.checkOutAt).getTime() - new Date(row.checkInAt).getTime()) / 60_000)
      : "";
  return [
    localDateKey(new Date(row.visitDate), timezone),
    visitorName(v),
    v.company ?? "",
    v.email ?? "",
    v.phone ?? "",
    row.host?.name ?? "",
    row.purpose,
    row.type === "walk_in" ? "Walk-in" : "Pre-registered",
    STATUS_LABEL[row.status as VisitStatus] ?? row.status,
    stamp(row.expectedAt),
    stamp(row.checkInAt),
    stamp(row.checkOutAt),
    minutes,
    row.autoCheckedOut ? "Yes" : "",
  ].map(csvCell);
};

/**
 * The filtered visits as CSV for Excel: a UTF-8 byte-order mark (so names with accents
 * survive), CRLF line ends and site-local "YYYY-MM-DD HH:mm" times.
 */
export const exportVisitsCsv = async (f: VisitFilters, viewer: AuthUser) => {
  const siteId = requireSiteId(viewer);
  const timezone = await siteTimezone(siteId);
  const rows = await findWithPeople(Visit, {
    ...historyOptions(f, viewer, siteId, timezone),
    limit: CSV_MAX_ROWS + 1, // one extra row tells us whether the file is cut short
  });
  const truncated = rows.length > CSV_MAX_ROWS;
  const lines = [CSV_COLUMNS.map(csvCell).join(","), ...rows.slice(0, CSV_MAX_ROWS).map((r) => toCsvRow(r, timezone).join(","))];
  const range = f.from || f.to ? `${f.from ?? "start"}-to-${f.to ?? localDateKey(new Date(), timezone)}` : localDateKey(new Date(), timezone);
  return {
    filename: `visits-${range}.csv`,
    csv: BOM + lines.join("\r\n") + "\r\n",
    rows: Math.min(rows.length, CSV_MAX_ROWS),
    truncated,
  };
};
