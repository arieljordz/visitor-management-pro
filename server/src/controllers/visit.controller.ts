// controllers/visit.controller.ts
import { Response } from "express";
import { asyncHandler } from "../middleware/error.middleware";
import { sendSuccess } from "../utils/helpers";
import * as frontDesk from "../services/frontDesk.service";
import * as reports from "../services/report.service";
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

export const listVisits = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { items, meta } = await reports.listVisits(req.query as unknown as reports.VisitListQuery, req.user!);
  sendSuccess(res, items, { meta });
});

/** A file, not the JSON envelope. The filename carries dates only, never a name. */
export const exportVisits = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { csv, filename, rows, truncated } = await reports.exportVisitsCsv(
    req.query as unknown as reports.VisitFilters,
    req.user!,
  );
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Row-Count", String(rows));
  if (truncated) res.setHeader("X-Truncated", "true");
  res.send(csv);
});
