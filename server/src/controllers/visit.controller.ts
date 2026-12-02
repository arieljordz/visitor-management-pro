// controllers/visit.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import * as frontDesk from "../services/frontDesk.service";
import type { AuthRequest } from "../types/auth.types";

export const lookup = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await frontDesk.lookup(req.body.q, req.user!));
});

export const onSite = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await frontDesk.onSite(req.user!));
});

export const expectedToday = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await frontDesk.expectedToday(req.user!));
});

export const checkIn = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await frontDesk.checkIn(req.params.id, req.user!), { message: "Checked in" });
});

export const checkOut = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await frontDesk.checkOut(req.params.id, req.user!), { message: "Checked out" });
});

export const walkIn = asyncHandler(async (req: AuthRequest, res: Response) => {
  const visit = await frontDesk.walkIn(req.body, req.user!);
  sendSuccess(res, visit, { status: 201, message: "Walk-in checked in" });
});

export const badge = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await frontDesk.badge(req.params.id, req.user!));
});
