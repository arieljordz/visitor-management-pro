// services/site.service.ts
// The site (building) everything belongs to, and its time zone.
import Site, { type ISiteDocument } from "../models/Site.model";
import { AppError } from "../middleware/error.middleware";
import type { AuthUser } from "../types/auth.types";
import type { BadgeLabelSize } from "../types/site.types";

export const DEFAULT_SITE = { name: "Main Office", timezone: "UTC", badgeLabelSize: "4x3" as const };

const notFound = () => new AppError("Site not found", 404);

/**
 * The site a request works in. Every account belongs to one; an account without
 * one predates Phase 3 and needs `npm run migrate:sites`.
 */
export const requireSiteId = (viewer: AuthUser): string => {
  if (!viewer.siteId) {
    throw new AppError("Your account is not linked to a site. Ask an administrator to run the site migration.", 409);
  }
  return viewer.siteId;
};

/** The zone that decides what "today" means at the site. */
export const siteTimezone = async (siteId: string): Promise<string> =>
  (await Site.findById(siteId).select("timezone").lean())?.timezone ?? "UTC";

/** Non-admins may read only their own site. */
export const getSite = async (id: string, viewer: AuthUser): Promise<ISiteDocument> => {
  if (viewer.role !== "admin" && id !== viewer.siteId) throw notFound();
  const site = await Site.findById(id);
  if (!site) throw notFound();
  return site;
};

export interface UpdateSiteInput {
  name?: string;
  address?: string;
  timezone?: string;
  badgeLabelSize?: BadgeLabelSize;
}

/** A new time zone moves where "today" starts for every list, report and the hourly job; stored times do not change. */
export const updateSite = async (id: string, input: UpdateSiteInput): Promise<ISiteDocument> => {
  const site = await Site.findByIdAndUpdate(id, { $set: input }, { new: true, runValidators: true });
  if (!site) throw notFound();
  return site;
};

/** The oldest site, created with defaults when there is none (seed and migration). */
export const ensureDefaultSite = async (
  defaults: Partial<typeof DEFAULT_SITE> & { address?: string } = {},
): Promise<{ site: ISiteDocument; created: boolean }> => {
  const existing = await Site.findOne().sort({ createdAt: 1 });
  if (existing) return { site: existing, created: false };
  return { site: await Site.create({ ...DEFAULT_SITE, ...defaults }), created: true };
};
