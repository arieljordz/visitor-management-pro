// services/appointments.service.ts
import { api } from "@/lib/api";
import type { ListParams } from "@/types/api.types";
import type {
  Appointment,
  AppointmentCreatePayload,
  AppointmentStatus,
  AppointmentUpdatePayload,
} from "@/types/appointment.types";

export type AppointmentSortColumn =
  | "createdAt"
  | "scheduledAt"
  | "purpose"
  | "status"
  | "visitor"
  | "visitorEmail"
  | "visitorPhone"
  | "visitorCompany"
  | "host";

export type AppointmentListParams = ListParams<AppointmentSortColumn> & {
  status?: AppointmentStatus;
  hostId?: string;
};

export const appointmentsService = {
  getAll: (params: AppointmentListParams = {}) => api.page<Appointment>("/appointments", { ...params }),
  getById: (id: string) => api.get<Appointment>(`/appointments/${id}`),
  createAppointment: (payload: AppointmentCreatePayload) => api.post<Appointment>("/appointments", payload),
  updateAppointment: (id: string, payload: AppointmentUpdatePayload) => api.put<Appointment>(`/appointments/${id}`, payload),
  approve: (id: string) => api.post<Appointment>(`/appointments/${id}/approve`),
  decline: (id: string, reason?: string) =>
    api.post<Appointment>(`/appointments/${id}/decline`, reason ? { reason } : {}),
  cancel: (id: string) => api.post<Appointment>(`/appointments/${id}/cancel`),
  deleteAppointment: (id: string) => api.delete(`/appointments/${id}`),
};

export default appointmentsService;
