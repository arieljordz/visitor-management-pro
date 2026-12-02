// services/sampleData.service.ts
// Sample hosts, visitors, appointments and visits for trying out a real deployment.
// Unlike the dev seed it deletes nothing, sends no email and creates no account with a
// known password: sample hosts are invite-pending. Every sample person has an address at
// SAMPLE_DOMAIN (".invalid" can never receive mail), which is how removeSampleData finds them.
import { Types } from "mongoose";
import Appointment from "../models/Appointment.model";
import Site from "../models/Site.model";
import User from "../models/User.model";
import UserToken from "../models/UserToken.model";
import Visit from "../models/Visit.model";
import Visitor from "../models/Visitor.model";
import { AppError } from "../middleware/error.middleware";
import { localDateKey, localDateToUtc } from "../utils/timezone";
import { generateQrToken } from "./visit.service";

export const SAMPLE_DOMAIN = "sample.invalid";
const sampleEmail = new RegExp(`@${SAMPLE_DOMAIN.replace(".", "\\.")}$`);

const HOSTS = [
  ["Maria Santos", "maria.santos"],
  ["Paolo Reyes", "paolo.reyes"],
] as const;

const VISITORS = [
  ["Andrea", "Cruz", "Northwind Traders"],
  ["Ben", "Villanueva", "Contoso"],
  ["Carmen", "Dizon", "Fabrikam"],
  ["Daniel", "Lim", "Northwind Traders"],
  ["Erika", "Bautista", "Tailspin Toys"],
  ["Francis", "Ong", "Contoso"],
  ["Grace", "Mercado", "Litware"],
  ["Henry", "Tan", "Adventure Works"],
  ["Isabel", "Ramos", "Fabrikam"],
  ["Jose", "Navarro", ""],
] as const;

const PURPOSES = ["Project kickoff", "Quarterly review", "Interview", "Vendor demo", "Contract signing", "Site inspection", "Delivery"];

export interface SampleDataResult {
  siteName: string;
  timezone: string;
  hosts: number;
  visitors: number;
  appointments: number;
  visits: number;
}

const MIN = 60_000;

/** Adds the sample data to the (only) site. Refuses if sample data is already there. */
export const addSampleData = async (now: Date = new Date()): Promise<SampleDataResult> => {
  const site = await Site.findOne().sort({ createdAt: 1 });
  if (!site) throw new AppError("No site yet. Run the site migration or create-admin first.", 400);
  const admin = await User.findOne({ siteId: site._id, role: "admin", isActive: true }).sort({ createdAt: 1 });
  if (!admin) throw new AppError("The site has no active admin to record as the creator.", 400);
  if ((await User.exists({ email: sampleEmail })) || (await Visitor.exists({ email: sampleEmail }))) {
    throw new AppError("Sample data is already there. Remove it first (--remove).", 409);
  }

  const tz = site.timezone;
  const siteId = site._id;
  const todayKey = localDateKey(now, tz);
  const dayKey = (offset: number) => {
    const [y, m, d] = todayKey.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
  };
  /** hh:mm on the site's wall clock, `offset` days from today. */
  const at = (offset: number, hour: number, minute = 0) =>
    new Date(localDateToUtc(dayKey(offset), tz).getTime() + (hour * 60 + minute) * MIN);
  const todayStart = at(0, 0);
  const todayEnd = at(1, 0);

  const hosts = [];
  for (const [name, local] of HOSTS) {
    // No password: invite-pending, so nobody can sign in as a sample host.
    hosts.push(await User.create({ name, email: `${local}@${SAMPLE_DOMAIN}`, role: "host", siteId, isActive: true, isEmailVerified: false }));
  }
  const hostIds = [admin._id, ...hosts.map((h) => h._id)];

  const visitors: { _id: unknown }[] = [];
  for (const [i, [firstname, lastname, company]] of VISITORS.entries()) {
    visitors.push(
      await Visitor.create({
        firstname,
        lastname,
        company: company || undefined,
        email: `${firstname}.${lastname}@${SAMPLE_DOMAIN}`.toLowerCase(),
        phone: `+63 917 555 ${String(1000 + i).slice(1)}`,
        siteId,
      }),
    );
  }

  let appointments = 0;
  let visits = 0;
  let n = 0;
  const next = () => {
    const i = n++;
    return { visitor: visitors[i % visitors.length], hostId: hostIds[i % hostIds.length], purpose: PURPOSES[i % PURPOSES.length] };
  };

  /** An approved appointment and its visit, in any state. */
  const booked = async (
    scheduledAt: Date,
    visit: { status: string; checkInAt?: Date; checkOutAt?: Date; autoCheckedOut?: boolean },
  ) => {
    const { visitor, hostId, purpose } = next();
    const appt = await Appointment.create({
      visitorId: visitor._id,
      hostId,
      createdBy: admin._id,
      siteId,
      purpose,
      scheduledAt,
      status: "approved",
      decidedAt: new Date(scheduledAt.getTime() - 2 * 24 * 60 * MIN),
      decidedBy: hostId,
    });
    appointments++;
    await Visit.create({
      visitorId: visitor._id,
      hostId,
      siteId,
      appointmentId: appt._id,
      purpose,
      type: "pre_registered",
      status: visit.status,
      expectedAt: scheduledAt,
      checkInAt: visit.checkInAt ?? null,
      checkedInBy: visit.checkInAt ? admin._id : null,
      checkOutAt: visit.checkOutAt ?? null,
      checkedOutBy: visit.checkOutAt && !visit.autoCheckedOut ? admin._id : null,
      autoCheckedOut: !!visit.autoCheckedOut,
      qrToken: generateQrToken(),
    });
    visits++;
  };

  const walkIn = async (checkInAt: Date, checkOutAt?: Date) => {
    const { visitor, hostId } = next();
    await Visit.create({
      visitorId: visitor._id,
      hostId,
      siteId,
      purpose: "Delivery",
      type: "walk_in",
      status: checkOutAt ? "checked_out" : "checked_in",
      expectedAt: checkInAt,
      checkInAt,
      checkedInBy: admin._id,
      checkOutAt: checkOutAt ?? null,
      checkedOutBy: checkOutAt ? admin._id : null,
      qrToken: generateQrToken(),
    });
    visits++;
  };

  // The past six days: completed visits, a few no-shows, one forgotten check-out.
  for (let d = -6; d <= -1; d++) {
    await booked(at(d, 9), { status: "checked_out", checkInAt: at(d, 9, 5), checkOutAt: at(d, 10, 40) });
    await booked(at(d, 14), { status: "checked_out", checkInAt: at(d, 13, 55), checkOutAt: at(d, 15, 20) });
    if (d % 2 === 0) await booked(at(d, 11), { status: "no_show" });
    if (d === -3) await booked(at(d, 16), { status: "checked_out", checkInAt: at(d, 16, 10), checkOutAt: at(d + 1, 0), autoCheckedOut: true });
    if (d === -2) await walkIn(at(d, 10, 30), at(d, 10, 55));
  }

  // Today, relative to now so nobody has checked in in the future.
  const earliest = (t: Date) => new Date(Math.max(t.getTime(), todayStart.getTime() + 5 * MIN));
  await booked(earliest(new Date(now.getTime() - 3 * 60 * MIN)), {
    status: "checked_out",
    checkInAt: earliest(new Date(now.getTime() - 3 * 60 * MIN)),
    checkOutAt: earliest(new Date(now.getTime() - 2 * 60 * MIN)),
  });
  await booked(earliest(new Date(now.getTime() - 70 * MIN)), { status: "checked_in", checkInAt: earliest(new Date(now.getTime() - 65 * MIN)) });
  await walkIn(earliest(new Date(now.getTime() - 20 * MIN)));
  // Still expected today: business hours that are still ahead, else soon after now.
  const later = [10, 14, 16].map((h) => at(0, h)).filter((t) => t > now);
  while (later.length < 3) later.push(new Date(now.getTime() + (later.length + 1) * 40 * MIN));
  for (const t of later) if (t < todayEnd) await booked(t, { status: "expected" });

  // Coming up, plus requests waiting for a decision.
  await booked(at(1, 10), { status: "expected" });
  await booked(at(2, 15), { status: "expected" });
  for (const [offset, status] of [[1, "pending"], [3, "pending"], [2, "declined"], [4, "cancelled"]] as const) {
    const { visitor, hostId, purpose } = next();
    await Appointment.create({
      visitorId: visitor._id,
      hostId,
      createdBy: admin._id,
      siteId,
      purpose,
      scheduledAt: at(offset, 11),
      status,
      ...(status === "pending" ? {} : { decidedAt: now, decidedBy: hostId }),
      ...(status === "declined" ? { declineReason: "Fully booked that day" } : {}),
    });
    appointments++;
  }

  return { siteName: site.name, timezone: tz, hosts: hosts.length, visitors: visitors.length, appointments, visits };
};

/** Deletes exactly what addSampleData created (found by SAMPLE_DOMAIN), nothing else. */
export const removeSampleData = async () => {
  const visitorIds = (await Visitor.find({ email: sampleEmail }).select("_id")).map((v) => v._id);
  const hostIds = (await User.find({ email: sampleEmail }).select("_id")).map((u) => u._id as Types.ObjectId);
  const either = { $or: [{ visitorId: { $in: visitorIds } }, { hostId: { $in: hostIds } }] };
  const visits = await Visit.deleteMany(either);
  const appointments = await Appointment.deleteMany(either);
  const visitors = await Visitor.deleteMany({ _id: { $in: visitorIds } });
  await UserToken.deleteMany({ userId: { $in: hostIds } });
  const hosts = await User.deleteMany({ _id: { $in: hostIds } });
  return {
    hosts: hosts.deletedCount,
    visitors: visitors.deletedCount,
    appointments: appointments.deletedCount,
    visits: visits.deletedCount,
  };
};
