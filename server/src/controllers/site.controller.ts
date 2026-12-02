// controllers/site.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import * as siteService from "../services/site.service";
import type { AuthRequest } from "../types/auth.types";

export const getSite = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await siteService.getSite(req.params.id, req.user!));
});

export const updateSite = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await siteService.updateSite(req.params.id, req.body), { message: "Site updated" });
});
