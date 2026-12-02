// middleware/rateLimit.middleware.ts
import rateLimit, { type Options } from "express-rate-limit";
import { AppError } from "./error.middleware";

/**
 * Per-IP limiter for /api/auth/*. Disabled under NODE_ENV=test unless `enabled` is forced
 * (the rate-limit test builds its own instance). `trust proxy` makes req.ip the client IP.
 */
export const createLimiter = (limit: number, windowMs: number, opts: { enabled?: boolean } = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => (opts.enabled === undefined ? process.env.NODE_ENV === "test" : !opts.enabled),
    handler: (_req, _res, next, options: Options) =>
      next(new AppError("Too many requests. Please wait a few minutes and try again.", options.statusCode)),
  });

const FIFTEEN_MINUTES = 15 * 60 * 1000;

/** Everything under /api/auth (includes refresh, which the app calls on load). */
export const authLimiter = createLimiter(300, FIFTEEN_MINUTES);

/** Credential and email-sending endpoints: login, forgot, reset, accept-invite. */
export const sensitiveAuthLimiter = createLimiter(10, FIFTEEN_MINUTES);
