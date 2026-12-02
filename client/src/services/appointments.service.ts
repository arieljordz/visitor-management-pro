// services/appointments.service.ts
import { api } from "@/lib/api";
import type { ListParams } from "@/types/api.types";
import type { Appointment, AppointmentFormData } from "@/types/appointment.types";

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

export const appointmentsService = {
  getAll: (params: ListParams<AppointmentSortColumn> = {}) => api.page<Appointment>("/appointments", { ...params }),
  getById: (id: string) => api.get<Appointment>(`/appointments/${id}`),
  createAppointment: (payload: AppointmentFormData) => {
    const { status, ...body } = payload; // new appointments always start as pending
    return api.post<Appointment>("/appointments", body);
  },
  updateAppointment: (id: string, payload: AppointmentFormData) => api.put<Appointment>(`/appointments/${id}`, payload),
  deleteAppointment: (id: string) => api.delete(`/appointments/${id}`),
};

export default appointmentsService;
