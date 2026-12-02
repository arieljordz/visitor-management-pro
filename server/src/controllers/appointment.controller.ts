// controllers/appointment.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import * as appointmentService from "../services/appointment.service";
import type { AuthRequest } from "../types/auth.types";

export const getAllAppointments = asyncHandler(async (req: AuthRequest, res: Response) => {
  const query = req.query as unknown as appointmentService.AppointmentListQuery;
  const { items, meta } = await appointmentService.listAppointments(query, req.user!);
  sendSuccess(res, items, { meta });
});

export const getAppointmentById = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await appointmentService.getAppointment(req.params.id, req.user!));
});

export const createAppointment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const appointment = await appointmentService.createAppointment(req.body, req.user!);
  sendSuccess(res, appointment, { status: 201, message: "Appointment created successfully" });
});

export const updateAppointment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const appointment = await appointmentService.updateAppointment(req.params.id, req.body, req.user!);
  sendSuccess(res, appointment, { message: "Appointment updated successfully" });
});

export const approveAppointment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const appointment = await appointmentService.approveAppointment(req.params.id, req.user!);
  sendSuccess(res, appointment, { message: "Appointment approved" });
});

export const declineAppointment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const appointment = await appointmentService.declineAppointment(req.params.id, req.user!, req.body?.reason);
  sendSuccess(res, appointment, { message: "Appointment declined" });
});

export const cancelAppointment = asyncHandler(async (req: AuthRequest, res: Response) => {
  const appointment = await appointmentService.cancelAppointment(req.params.id, req.user!);
  sendSuccess(res, appointment, { message: "Appointment cancelled" });
});

export const deleteAppointment = asyncHandler(async (req: AuthRequest, res: Response) => {
  await appointmentService.deleteAppointment(req.params.id, req.user!);
  sendSuccess(res, null, { message: "Appointment deleted successfully" });
});

export const getAppointmentStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await appointmentService.appointmentStats(req.user!));
});
