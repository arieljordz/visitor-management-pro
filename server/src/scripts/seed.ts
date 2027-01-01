// scripts/seed.ts
// Resets the database and loads a demo site, users, visitors, appointments and visits for local development.
//   npm run seed            # local MongoDB only (localhost / 127.0.0.1)
//   npm run seed -- --yes   # required for any other host, e.g. a dev Atlas cluster
// Never runs with NODE_ENV=production. Demo credentials are listed in README.md (Local setup).
import mongoose from "mongoose";
import { env } from "../config/env";
import User from "../models/User.model";
import UserToken from "../models/UserToken.model";
import Visitor from "../models/Visitor.model";
import Appointment from "../models/Appointment.model";
import Site from "../models/Site.model";
import Visit from "../models/Visit.model";
import { createVisit } from "../services/visit.service";
import { assertNoRestore } from "../services/backup/state";
import { dayRangeInZone } from "../utils/timezone";

export const DEMO_PASSWORD = "Demo12345";

const DEMO_USERS = [
  { name: "Ada Admin", email: "admin@vmp.local", role: "admin" },
  { name: "Rita Reception", email: "reception@vmp.local", role: "receptionist" },
  { name: "Hugo Host", email: "host1@vmp.local", role: "host" },
  { name: "Hana Host", email: "host2@vmp.local", role: "host" },
] as const;

const DEMO_VISITORS = [
  ["Alice", "Santos", "Acme Corp"],
  ["Bruno", "Reyes", "Globex"],
  ["Carla", "Mendoza", "Initech"],
  ["Diego", "Cruz", "Hooli"],
  ["Elena", "Garcia", "Acme Corp"],
  ["Felix", "Tan", "Umbrella"],
] as const;

const isLocalUri = (uri: string) => /^mongodb(\+srv)?:\/\/([^@/]*@)?(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(uri);

/** Host name only, for the confirmation message (never the credentials). */
const hostOf = (uri: string) => uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];

async function seed() {
  if (env.isProduction) {
    console.error("Refusing to seed with NODE_ENV=production.");
    process.exit(1);
  }
  if (!isLocalUri(env.MONGODB_URI) && !process.argv.includes("--yes")) {
    console.error(
      `MONGODB_URI points at ${hostOf(env.MONGODB_URI)}, which is not local.\n` +
        "Seeding DELETES all users, visitors and appointments there. Re-run with `npm run seed -- --yes` to confirm.",
    );
    process.exit(1);
  }

  await mongoose.connect(env.MONGODB_URI);
  await assertNoRestore(mongoose.connection.db);
  console.log(`Seeding ${hostOf(env.MONGODB_URI)} ...`);

  await Promise.all(
    [User, UserToken, Visitor, Appointment, Visit, Site].map((model) => (model as typeof Site).deleteMany({})),
  );

  const site = await Site.create({
    name: "Demo HQ",
    address: "123 Demo Street, Makati",
    timezone: "Asia/Manila",
    badgeLabelSize: "4x3",
  });
  const siteId = site._id;

  const users = [];
  for (const u of DEMO_USERS) {
    // create() runs the pre-save hook, so the password is hashed.
    users.push(await User.create({ ...u, siteId, password: DEMO_PASSWORD, isActive: true, isEmailVerified: true }));
  }
  const [admin, reception, host1, host2] = users;

  const visitors = [];
  for (const [i, [firstname, lastname, company]] of DEMO_VISITORS.entries()) {
    visitors.push(
      await Visitor.create({
        firstname,
        lastname,
        email: `${firstname.toLowerCase()}.${lastname.toLowerCase()}@example.com`,
        phone: `+63 917 000 00${String(i).padStart(2, "0")}`,
        address: "123 Demo Street, Makati",
        company,
        siteId,
      }),
    );
  }

  // 09:00 site time, `offset` days from today in the site's zone (not the server's).
  const today = dayRangeInZone(new Date(), site.timezone).start;
  const day = (offset: number) => new Date(today.getTime() + (offset * 24 + 9) * 3600 * 1000);
  const decided = (by: typeof admin) => ({ decidedAt: new Date(), decidedBy: by._id });
  const appointments = await Appointment.create([
    { visitorId: visitors[0]._id, hostId: host1._id, createdBy: host1._id, purpose: "Quarterly review", scheduledAt: day(0), status: "approved", ...decided(host1) },
    { visitorId: visitors[1]._id, hostId: host1._id, createdBy: reception._id, purpose: "Contract signing", scheduledAt: day(1), status: "pending" },
    { visitorId: visitors[2]._id, hostId: host2._id, createdBy: reception._id, purpose: "Interview", scheduledAt: day(1), status: "pending" },
    { visitorId: visitors[3]._id, hostId: host2._id, createdBy: host2._id, purpose: "Site visit", scheduledAt: day(2), status: "approved", ...decided(host2) },
    { visitorId: visitors[4]._id, hostId: admin._id, createdBy: reception._id, purpose: "Vendor demo", scheduledAt: day(3), status: "declined", ...decided(admin) },
  ].map((a) => ({ ...a, siteId })));

  // Approved appointments have an expected visit; one walk-in is on site now.
  for (const a of appointments.filter((a) => a.status === "approved")) {
    await createVisit({
      visitorId: String(a.visitorId),
      hostId: String(a.hostId),
      siteId: String(site._id),
      purpose: a.purpose,
      type: "pre_registered",
      appointmentId: String(a._id),
      expectedAt: a.scheduledAt,
    });
  }
  await createVisit({
    visitorId: String(visitors[5]._id),
    hostId: String(host2._id),
    siteId: String(site._id),
    purpose: "Delivery",
    type: "walk_in",
    actorId: String(reception._id),
  });

  console.log(
    `Created site "${site.name}", ${users.length} users, ${visitors.length} visitors, ${appointments.length} appointments and 3 visits.`,
  );
  console.log("Demo sign-ins (local only): see Local setup in README.md.");
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error("Seed failed:", (err as Error).message);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
