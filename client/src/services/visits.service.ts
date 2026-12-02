// services/visits.service.ts
import { api } from "@/lib/api";
import type { BadgeData, LookupResult, Visit, WalkInPayload } from "@/types/visit.types";

export const visitsService = {
  /** POST so a scanned token or a typed name never ends up in a URL. */
  lookup: (q: string) => api.post<LookupResult>("/visits/lookup", { q }),
  onSite: () => api.get<Visit[]>("/visits/on-site"),
  expectedToday: () => api.get<Visit[]>("/visits/expected-today"),
  checkIn: (id: string) => api.post<Visit>(`/visits/${id}/check-in`),
  checkOut: (id: string) => api.post<Visit>(`/visits/${id}/check-out`),
  walkIn: (payload: WalkInPayload) => api.post<Visit>("/visits/walk-in", payload),
  badge: (id: string) => api.get<BadgeData>(`/visits/${id}/badge`),
};

export default visitsService;
