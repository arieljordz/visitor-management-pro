// controllers/dashboard.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import { dashboardSummary } from "../services/dashboard.service";
import type { AuthRequest } from "../types/auth.types";

export const summary = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await dashboardSummary(req.user!));
});
