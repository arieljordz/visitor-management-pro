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
router.use(restrictTo("admin")); // host scoping arrives with the Phase 2 roles

router.post("/", validate(createAppointmentSchema), createAppointment);
router.get("/", validate(listAppointmentsSchema), getAllAppointments);
router.get("/stats", getAppointmentStats);
router.get("/:id", validate(appointmentIdSchema), getAppointmentById);
router.put("/:id", validate(updateAppointmentSchema), updateAppointment);
router.delete("/:id", validate(appointmentIdSchema), deleteAppointment);

export default router;
