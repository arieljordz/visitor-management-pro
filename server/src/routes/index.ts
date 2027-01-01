// routes/index.ts
// Everything under /api. A new route also needs a line in docs/openapi.ts (a test checks).
import { Router } from "express";
import authRoutes from "./auth.routes";
import userRoutes from "./user.routes";
import visitorRoutes from "./visitor.routes";
import appointmentRoutes from "./appointment.routes";
import siteRoutes from "./site.routes";
import visitRoutes from "./visit.routes";
import dashboardRoutes from "./dashboard.routes";
import backupRoutes from "./backup.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/visitors", visitorRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/sites", siteRoutes);
router.use("/visits", visitRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/backup", backupRoutes);

export default router;
