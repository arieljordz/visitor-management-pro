import { z } from "zod";
import { idParams, objectId } from "../utils/validators";
import { newVisitorBody } from "./visitor.schemas";

export const visitIdSchema = { params: idParams };

// POST, not GET: q is a QR token or a person's name, and neither belongs in a URL
// (access logs keep URLs).
export const lookupSchema = {
  body: z.object({ q: z.string().trim().min(1, "Type a name or scan a code").max(200) }),
};

export const walkInSchema = {
  body: z
    .object({
      // Either an existing visitor, or a new one's details (matched by email, then phone).
      visitorId: objectId.optional(),
      visitor: newVisitorBody.optional(),
      hostId: objectId,
      purpose: z.string().trim().min(1, "Purpose is required").max(200),
    })
    .refine((b) => !!b.visitorId !== !!b.visitor, {
      message: "Choose a visitor or enter a new one",
      path: ["visitorId"],
    }),
};
