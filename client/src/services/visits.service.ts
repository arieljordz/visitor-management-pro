// services/visits.service.ts
import { api } from "@/lib/api";
import type { BadgeData, LookupResult, Visit, VisitStatus, WalkInPayload } from "@/types/visit.types";

export type VisitSortColumn = "date" | "visitor" | "company" | "host" | "status" | "checkInAt" | "checkOutAt";

/** Filters for the visit history (/reports). Dates are site-local "YYYY-MM-DD", inclusive. */
export interface VisitFilters {
  from?: string;
  to?: string;
  hostId?: string;
  status?: VisitStatus;
  q?: string;
  sortColumn?: VisitSortColumn;
  sortOrder?: "asc" | "desc";
}

export const visitsService = {
  /** POST so a scanned token or a typed name never ends up in a URL. */
  lookup: (q: string) => api.post<LookupResult>("/visits/lookup", { q }),
  onSite: () => api.get<Visit[]>("/visits/on-site"),
  expectedToday: () => api.get<Visit[]>("/visits/expected-today"),
  checkIn: (id: string) => api.post<Visit>(`/visits/${id}/check-in`),
  checkOut: (id: string) => api.post<Visit>(`/visits/${id}/check-out`),
  walkIn: (payload: WalkInPayload) => api.post<Visit>("/visits/walk-in", payload),
  badge: (id: string) => api.get<BadgeData>(`/visits/${id}/badge`),

  list: (filters: VisitFilters & { page: number; limit: number }) => api.page<Visit>("/visits", { ...filters }),
  /** The filtered history as a CSV file (same filters as `list`, no paging). */
  exportCsv: (filters: VisitFilters) => api.download("/visits/export.csv", { ...filters }, "visits.csv"),
};

export default visitsService;
