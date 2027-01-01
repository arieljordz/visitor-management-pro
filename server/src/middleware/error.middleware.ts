// middleware/error.middleware.ts
import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import { logger } from "../utils/logger";

/** `field` is the input it belongs to, so a form can show the message beside it. */
export interface FieldError {
  field: string;
  message: string;
}

/** Throw this for anything the caller should be told. Any other error becomes a plain 500. */
export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;
  public errors?: FieldError[];

  constructor(message: string, statusCode: number, errors?: FieldError[]) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;
    this.errors = errors;

    Error.captureStackTrace(this, this.constructor);
  }
}

// Error response shape: { success: false, message, errors? }
interface ErrorResponse {
  success: false;
  message: string;
  errors?: FieldError[];
}

// MongoDB Cast Error Handler
const handleCastErrorDB = (err: mongoose.Error.CastError): AppError =>
  new AppError(`Invalid ${err.path}`, 400);

// MongoDB Duplicate Field Error Handler (do not echo the value back: it may be personal data)
const handleDuplicateFieldsDB = (err: { keyValue?: Record<string, unknown> }): AppError => {
  const field = Object.keys(err.keyValue ?? {})[0] ?? "Value";
  return new AppError(`${field.charAt(0).toUpperCase() + field.slice(1)} already exists`, 409, [
    { field, message: "Already exists" },
  ]);
};

// MongoDB Validation Error Handler
const handleValidationErrorDB = (err: mongoose.Error.ValidationError): AppError => {
  const errors = Object.values(err.errors).map((val) => ({ field: val.path, message: val.message }));
  return new AppError("Validation failed", 400, errors);
};

// Normalise any thrown value into an AppError
const normalise = (err: any): AppError => {
  if (err instanceof AppError) return err;
  if (err instanceof mongoose.Error.CastError) return handleCastErrorDB(err);
  if (err?.code === 11000) return handleDuplicateFieldsDB(err);
  if (err instanceof mongoose.Error.ValidationError) return handleValidationErrorDB(err);
  if (err?.name === "JsonWebTokenError") return new AppError("Invalid token. Please log in again", 401);
  if (err?.name === "TokenExpiredError") return new AppError("Your token has expired. Please log in again", 401);
  if (err?.type === "entity.parse.failed") return new AppError("Invalid JSON format", 400);
  if (err?.status === 429) return new AppError("Too many requests, please try again later", 429);

  const unknown = new AppError("Something went wrong", 500);
  unknown.isOperational = false;
  return unknown;
};

/** Last middleware: turns every error into `{ success: false, message, errors? }` and logs the 500s. */
const errorHandler = (err: any, req: Request, res: Response, _next: NextFunction): void => {
  const error = normalise(err);

  if (error.statusCode === 503) res.setHeader("Retry-After", "30"); // expected, e.g. during a restore
  else if (error.statusCode >= 500) {
    logger.error("Unhandled error", {
      method: req.method,
      path: req.path, // path only: query strings may carry personal data
      name: err?.name,
      message: err?.message,
      stack: process.env.NODE_ENV === "production" ? undefined : err?.stack,
    });
  }

  const body: ErrorResponse = { success: false, message: error.message };
  if (error.errors?.length) body.errors = error.errors;

  res.status(error.statusCode).json(body);
};

// 404 Not Found Handler
const notFound = (req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError(`Not found - ${req.method} ${req.path}`, 404));
};

/** Wraps a handler so a rejected promise reaches the error handler. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const asyncHandler =
  (fn: (req: any, res: Response, next: NextFunction) => unknown) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export { errorHandler, notFound, asyncHandler };
