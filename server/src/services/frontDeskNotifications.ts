// services/frontDeskNotifications.ts
// Emails sent from the front desk. Callers wrap these in `notify(...)` so a failing
// provider never fails a check-in.
import Site from "../models/Site.model";
import User from "../models/User.model";
import Visit from "../models/Visit.model";
import Visitor from "../models/Visitor.model";
import { visitorName } from "../utils/helpers";
import { formatInZone } from "../utils/timezone";
import { sendEmail } from "./email";
import { hostArrivalEmail } from "./email/templates";

/** To the host, when their visitor checks in (pre-registered or walk-in). */
export const sendHostArrival = async (visitId: string) => {
  const visit = await Visit.findById(visitId);
  if (!visit) throw new Error(`visit ${visitId} not found`);
  const [visitor, host, site] = await Promise.all([
    Visitor.findById(visit.visitorId),
    User.findById(visit.hostId),
    Site.findById(visit.siteId),
  ]);
  if (!visitor || !host || !site) throw new Error(`visit ${visitId} has missing references`);
  await sendEmail(
    hostArrivalEmail({
      to: host.email,
      hostName: host.name,
      visitorName: visitorName(visitor),
      company: visitor.company,
      purpose: visit.purpose,
      siteName: site.name,
      at: formatInZone(visit.checkInAt ?? new Date(), site.timezone),
      walkIn: visit.type === "walk_in",
    }),
  );
};
