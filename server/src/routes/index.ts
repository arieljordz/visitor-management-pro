import { Router } from "express";
import authRoutes from "./auth.routes";
import userRoutes from "./user.routes";
import visitorRoutes from "./visitor.routes";
import appointmentRoutes from "./appointment.routes";
import siteRoutes from "./site.routes";
import visitRoutes from "./visit.routes";

const router = Router();

router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/visitors", visitorRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/sites", siteRoutes);
router.use("/visits", visitRoutes);

export default router;
