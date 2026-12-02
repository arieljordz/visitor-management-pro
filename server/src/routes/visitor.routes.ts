// routes/visitor.routes.ts
import express from "express";
import {
  getAllVisitors,
  getVisitorById,
  updateVisitor,
  deleteVisitor,
  getVisitorStats,
  createVisitor,
} from "../controllers/visitor.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import {
  createVisitorSchema,
  listVisitorsSchema,
  updateVisitorSchema,
  visitorIdSchema,
} from "../schemas/visitor.schemas";

const router = express.Router();

router.use(protect);
router.use(restrictTo("admin")); // receptionist access arrives with the Phase 2 roles

router.post("/", validate(createVisitorSchema), createVisitor);
router.get("/", validate(listVisitorsSchema), getAllVisitors);
router.get("/stats", getVisitorStats);
router.get("/:id", validate(visitorIdSchema), getVisitorById);
router.put("/:id", validate(updateVisitorSchema), updateVisitor);
router.delete("/:id", validate(visitorIdSchema), deleteVisitor);

export default router;
