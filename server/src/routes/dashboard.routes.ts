// routes/dashboard.routes.ts
// Every role; hosts get a summary of their own visitors only.
import express from "express";
import { summary } from "../controllers/dashboard.controller";
import { protect, restrictTo } from "../middleware/auth.middleware";

const router = express.Router();

router.get("/summary", protect, restrictTo("admin", "receptionist", "host"), summary);

export default router;
