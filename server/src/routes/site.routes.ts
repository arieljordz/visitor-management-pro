// routes/site.routes.ts
import express from "express";
import { getSite, updateSite } from "../controllers/site.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";
import { validate } from "../middleware/validate.middleware";
import { siteIdSchema, updateSiteSchema } from "../schemas/site.schemas";

const router = express.Router();

router.use(protect);

// Everyone reads their own site (timezone for displaying times); admins edit it.
router.get("/:id", restrictTo("admin", "receptionist", "host"), validate(siteIdSchema), getSite);
router.patch("/:id", restrictTo("admin"), validate(updateSiteSchema), updateSite);

export default router;
