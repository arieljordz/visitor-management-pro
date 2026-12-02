// routes/visit.routes.ts
// Front desk: reception and admins only. (GET /visits for reports arrives in Phase 6.)
import express from "express";
import { badge, checkIn, checkOut, expectedToday, lookup, onSite, walkIn } from "../controllers/visit.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import { lookupSchema, visitIdSchema, walkInSchema } from "../schemas/visit.schemas";

const router = express.Router();

router.use(protect);
router.use(restrictTo("admin", "receptionist"));

router.post("/lookup", validate(lookupSchema), lookup);
router.get("/on-site", onSite);
router.get("/expected-today", expectedToday);
router.post("/walk-in", validate(walkInSchema), walkIn);
router.post("/:id/check-in", validate(visitIdSchema), checkIn);
router.post("/:id/check-out", validate(visitIdSchema), checkOut);
router.get("/:id/badge", validate(visitIdSchema), badge);

export default router;
