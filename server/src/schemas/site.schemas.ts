// schemas/site.schemas.ts
// Request rules for /api/sites.
import { z } from "zod";
import { idParams } from "../utils/validators";
import { BADGE_LABEL_SIZES } from "../types/site.types";
import { isValidTimeZone } from "../utils/timezone";

export const siteIdSchema = { params: idParams };

export const updateSiteSchema = {
  params: idParams,
  body: z
    .object({
      name: z.string().trim().min(2, "Name must be between 2 and 100 characters").max(100),
      address: z.string().trim().max(200),
      timezone: z.string().trim().refine(isValidTimeZone, "Unknown time zone (use an IANA name like Asia/Manila)"),
      badgeLabelSize: z.enum(BADGE_LABEL_SIZES),
    })
    .partial()
    .refine((b) => Object.keys(b).length > 0, { message: "Nothing to update" }),
};
