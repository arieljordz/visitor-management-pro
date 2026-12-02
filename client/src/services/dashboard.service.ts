// services/dashboard.service.ts
import { api } from "@/lib/api";
import type { DashboardSummary } from "@/types/dashboard.types";

export const dashboardService = {
  summary: () => api.get<DashboardSummary>("/dashboard/summary"),
};

export default dashboardService;
