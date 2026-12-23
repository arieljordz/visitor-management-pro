// middleware/validate.middleware.ts
import { Request, Response, NextFunction } from "express";
import { ZodTypeAny, ZodError } from "zod";
import { AppError } from "./error.middleware";

/** A route's schemas, by the part of the request they check. The API reference reads them too. */
export interface RequestSchemas {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
}

const toErrors = (err: ZodError) =>
  err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));

/**
 * Validates and replaces req.body / req.query / req.params with the parsed values.
 * Express 5 exposes req.query as a getter, so it is redefined instead of assigned.
 */
export const validate =
  (schemas: RequestSchemas) => (req: Request, _res: Response, next: NextFunction) => {
    const errors: { field: string; message: string }[] = [];

    for (const key of ["params", "query", "body"] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        errors.push(...toErrors(result.error).map((e) => ({ ...e, field: e.field ? `${key}.${e.field}` : key })));
        continue;
      }
      Object.defineProperty(req, key, { value: result.data, writable: true, configurable: true, enumerable: true });
    }

    if (errors.length) {
      return next(new AppError("Validation failed", 400, errors));
    }
    next();
  };

export default validate;
