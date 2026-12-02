// routes/visit.routes.ts
// Front desk (reception and admins) and the visit history behind /reports.
import express from "express";
import {
  badge,
  checkIn,
  checkOut,
  expectedToday,
  exportVisits,
  listVisits,
  lookup,
  onSite,
  walkIn,
} from "../controllers/visit.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  exportVisitsSchema,
  listVisitsSchema,
  lookupSchema,
  visitIdSchema,
  walkInSchema,
} from "../schemas/visit.schemas";

const router = express.Router();
const desk = restrictTo("admin", "receptionist");

router.use(protect);

// Hosts may list their own visits; the service forces hostId to theirs.
router.get("/", restrictTo("admin", "receptionist", "host"), validate(listVisitsSchema), listVisits);
router.get("/export.csv", desk, validate(exportVisitsSchema), exportVisits);

router.post("/lookup", desk, validate(lookupSchema), lookup);
router.get("/on-site", desk, onSite);
router.get("/expected-today", desk, expectedToday);
router.post("/walk-in", desk, validate(walkInSchema), walkIn);
router.post("/:id/check-in", desk, validate(visitIdSchema), checkIn);
router.post("/:id/check-out", desk, validate(visitIdSchema), checkOut);
router.get("/:id/badge", desk, validate(visitIdSchema), badge);

export default router;
