// controllers/visitor.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import * as visitorService from "../services/visitor.service";
import type { AuthRequest } from "../types/auth.types";
import type { ListQuery } from "../utils/validators";

export const getAllVisitors = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { items, meta } = await visitorService.listVisitors(req.query as unknown as ListQuery);
  sendSuccess(res, items, { meta });
});

export const getVisitorById = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await visitorService.getVisitor(req.params.id));
});

export const createVisitor = asyncHandler(async (req: AuthRequest, res: Response) => {
  const visitor = await visitorService.createVisitor(req.body, req.user!.id);
  sendSuccess(res, visitor, { status: 201, message: "Visitor created successfully" });
});

export const updateVisitor = asyncHandler(async (req: AuthRequest, res: Response) => {
  const visitor = await visitorService.updateVisitor(req.params.id, req.body);
  sendSuccess(res, visitor, { message: "Visitor updated successfully" });
});

export const deleteVisitor = asyncHandler(async (req: AuthRequest, res: Response) => {
  await visitorService.deleteVisitor(req.params.id);
  sendSuccess(res, null, { message: "Visitor deleted successfully" });
});

export const getVisitorStats = asyncHandler(async (_req: AuthRequest, res: Response) => {
  sendSuccess(res, await visitorService.visitorStats());
});
