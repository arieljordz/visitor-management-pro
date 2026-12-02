// routes/appointment.routes.ts
import express from "express";
import {
  getAllAppointments,
  getAppointmentById,
  updateAppointment,
  deleteAppointment,
  getAppointmentStats,
  createAppointment,
} from "../controllers/appointment.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  appointmentIdSchema,
  createAppointmentSchema,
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
// Replaced by cancel in Phase 4.
router.delete("/:id", restrictTo("admin"), validate(appointmentIdSchema), deleteAppointment);

export default router;
