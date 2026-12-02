// controllers/visitor.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import * as visitorService from "../services/visitor.service";
import { requireSiteId } from "../services/site.service";
import type { AuthRequest } from "../types/auth.types";
import type { ListQuery } from "../utils/validators";

const site = (req: AuthRequest) => requireSiteId(req.user!);

export const getAllVisitors = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { items, meta } = await visitorService.listVisitors(req.query as unknown as ListQuery, site(req));
  sendSuccess(res, items, { meta });
});

export const getVisitorById = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await visitorService.getVisitor(req.params.id, site(req)));
});

export const createVisitor = asyncHandler(async (req: AuthRequest, res: Response) => {
  const visitor = await visitorService.createVisitor(req.body, site(req));
  sendSuccess(res, visitor, { status: 201, message: "Visitor created successfully" });
});

export const updateVisitor = asyncHandler(async (req: AuthRequest, res: Response) => {
  const visitor = await visitorService.updateVisitor(req.params.id, req.body, site(req));
  sendSuccess(res, visitor, { message: "Visitor updated successfully" });
});

export const deleteVisitor = asyncHandler(async (req: AuthRequest, res: Response) => {
  await visitorService.deleteVisitor(req.params.id, site(req));
  sendSuccess(res, null, { message: "Visitor deleted successfully" });
});

export const getVisitorStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  sendSuccess(res, await visitorService.visitorStats(site(req)));
});
