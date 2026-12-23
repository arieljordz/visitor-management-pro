// utils/helpers.ts
import { Response } from "express";

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Standard success response: { success: true, data, meta?, message? } */
export const sendSuccess = <T>(
  res: Response,
  data: T,
  options: { status?: number; meta?: PageMeta | Record<string, unknown>; message?: string } = {},
) => {
  const { status = 200, meta, message } = options;
  return res.status(status).json({
    success: true,
    ...(message ? { message } : {}),
    data,
    ...(meta ? { meta } : {}),
  });
};

export const buildPageMeta = (page: number, limit: number, total: number): PageMeta => ({
  page,
  limit,
  total,
  totalPages: Math.max(1, Math.ceil(total / limit)),
});

/** Escape user input before using it in a RegExp. */
export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The name to show for a visitor. Records from before `fullname` existed have only its parts. */
export const visitorName = (v?: { fullname?: string; firstname?: string; lastname?: string } | null): string =>
  v?.fullname || [v?.firstname, v?.lastname].filter(Boolean).join(" ");
