// routes/appointment.routes.ts
import express from "express";
import {
  getAllAppointments,
  getAppointmentById,
  updateAppointment,
  deleteAppointment,
  getAppointmentStats,
  createAppointment,
  approveAppointment,
  declineAppointment,
  cancelAppointment,
} from "../controllers/appointment.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  appointmentIdSchema,
  createAppointmentSchema,
  declineAppointmentSchema,
  listAppointmentsSchema,
  updateAppointmentSchema,
} from "../schemas/appointment.schemas";

const router = express.Router();

router.use(protect);
const everyone = restrictTo("admin", "receptionist", "host");

// Hosts are scoped to their own appointments in the service layer.
router.post("/", everyone, validate(createAppointmentSchema), createAppointment);
router.get("/", everyone, validate(listAppointmentsSchema), getAllAppointments);
router.get("/stats", restrictTo("admin", "receptionist"), getAppointmentStats);
router.get("/:id", everyone, validate(appointmentIdSchema), getAppointmentById);
router.put("/:id", everyone, validate(updateAppointmentSchema), updateAppointment);
// Decisions belong to the host (own appointments, enforced by the service) or an admin.
const deciders = restrictTo("admin", "host");
router.post("/:id/approve", deciders, validate(appointmentIdSchema), approveAppointment);
router.post("/:id/decline", deciders, validate(declineAppointmentSchema), declineAppointment);
router.post("/:id/cancel", deciders, validate(appointmentIdSchema), cancelAppointment);
// Admin clean-up; everyday use is cancel. Refused once the visitor has arrived.
router.delete("/:id", restrictTo("admin"), validate(appointmentIdSchema), deleteAppointment);

export default router;
