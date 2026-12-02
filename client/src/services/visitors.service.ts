// services/visitors.service.ts
import { api } from "@/lib/api";
import type { ListParams } from "@/types/api.types";
import type { Visitor, VisitorInput } from "@/types/visitor.types";

export type VisitorSortColumn = "createdAt" | "fullname" | "firstname" | "lastname" | "email" | "phone" | "company";

export const visitorsService = {
  getAll: (params: ListParams<VisitorSortColumn> = {}) => api.page<Visitor>("/visitors", { ...params }),
  getById: (id: string) => api.get<Visitor>(`/visitors/${id}`),
  createVisitor: (payload: VisitorInput) => api.post<Visitor>("/visitors", payload),
  updateVisitor: (id: string, payload: Partial<VisitorInput>) => api.put<Visitor>(`/visitors/${id}`, payload),
  deleteVisitor: (id: string) => api.delete(`/visitors/${id}`),
};

export default visitorsService;
