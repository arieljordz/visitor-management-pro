// migrations/sites.ts
// Brings data from before Phase 3 onto the Site model. Idempotent: running it
// again changes nothing. Uses raw collection updates so legacy documents that
// fail today's validation can still be fixed.
import Site from "../models/Site.model";
import User from "../models/User.model";
import Visitor from "../models/Visitor.model";
import Appointment from "../models/Appointment.model";
import Visit from "../models/Visit.model";
import { ensureDefaultSite } from "../services/site.service";

export interface SiteMigrationResult {
  siteId: string;
  siteCreated: boolean;
  users: number;
  visitors: number;
  appointments: number;
  droppedIndexes: string[];
}

const missing = (field: string) => ({ $or: [{ [field]: { $exists: false } }, { [field]: null }] });

export const migrateToSites = async (
  opts: { siteName?: string; timezone?: string } = {},
): Promise<SiteMigrationResult> => {
  const { site, created } = await ensureDefaultSite({
    ...(opts.siteName ? { name: opts.siteName } : {}),
    ...(opts.timezone ? { timezone: opts.timezone } : {}),
  });
  const siteId = site._id;

  const users = await User.collection.updateMany(missing("siteId"), { $set: { siteId } });

  // Visitors: add the site; drop the old per-visitor host (hosts live on appointments and visits).
  const visitors = await Visitor.collection.updateMany(
    { $or: [...missing("siteId").$or, { hostId: { $exists: true } }] },
    [{ $set: { siteId: { $ifNull: ["$siteId", siteId] } } }, { $unset: "hostId" }],
  );

  // Appointments: site, creator (the host, the best guess), and visitDate → scheduledAt.
  const appointments = await Appointment.collection.updateMany(
    {
      $or: [
        { siteId: { $exists: false } },
        { siteId: null },
        { createdBy: { $exists: false } },
        { scheduledAt: { $exists: false } },
        { visitDate: { $exists: true } },
      ],
    },
    [
      {
        $set: {
          siteId: { $ifNull: ["$siteId", siteId] },
          createdBy: { $ifNull: ["$createdBy", "$hostId"] },
          scheduledAt: { $ifNull: ["$scheduledAt", "$visitDate"] },
        },
      },
      { $unset: "visitDate" },
    ],
  );

  // Old indexes (e.g. a unique visitor email, or { visitorId, visitDate }) go; current ones are built.
  const droppedIndexes: string[] = [];
  for (const model of [Site, Visitor, Appointment, Visit]) {
    const dropped = await model.syncIndexes();
    droppedIndexes.push(...dropped.map((name) => `${model.collection.name}.${name}`));
  }

  return {
    siteId: String(siteId),
    siteCreated: created,
    users: users.modifiedCount,
    visitors: visitors.modifiedCount,
    appointments: appointments.modifiedCount,
    droppedIndexes,
  };
};
