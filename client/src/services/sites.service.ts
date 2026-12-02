// services/sites.service.ts
import { api } from "@/lib/api";
import type { Site, SiteInput } from "@/types/site.types";

export const sitesService = {
  getById: (id: string) => api.get<Site>(`/sites/${id}`),
  update: (id: string, payload: SiteInput) => api.patch<Site>(`/sites/${id}`, payload),
};

export default sitesService;
