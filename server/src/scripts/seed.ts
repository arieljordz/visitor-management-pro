// scripts/seed.ts
// Resets the database and loads demo users, visitors and appointments for local development.
//   npm run seed            # local MongoDB only (localhost / 127.0.0.1)
//   npm run seed -- --yes   # required for any other host, e.g. a dev Atlas cluster
// Never runs with NODE_ENV=production. Demo credentials are listed in server/.env.example.
import mongoose from "mongoose";
import { env } from "../config/env";
import User from "../models/User.model";
import UserToken from "../models/UserToken.model";
import Visitor from "../models/Visitor.model";
import Appointment from "../models/Appointment.model";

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
  console.log(`Seeding ${hostOf(env.MONGODB_URI)} ...`);

  await Promise.all([User.deleteMany({}), UserToken.deleteMany({}), Visitor.deleteMany({}), Appointment.deleteMany({})]);

  const users = [];
  for (const u of DEMO_USERS) {
    // create() runs the pre-save hook, so the password is hashed.
    users.push(await User.create({ ...u, password: DEMO_PASSWORD, isActive: true, isEmailVerified: true }));
  }
  const [admin, , host1, host2] = users;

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
        hostId: admin._id,
      }),
    );
  }

  const day = (offset: number) => {
    const d = new Date();
    d.setUTCHours(1, 0, 0, 0); // 09:00 in Asia/Manila
    d.setUTCDate(d.getUTCDate() + offset);
    return d;
  };
  await Appointment.create([
    { visitorId: visitors[0]._id, hostId: host1._id, purpose: "Quarterly review", visitDate: day(0), status: "approved" },
    { visitorId: visitors[1]._id, hostId: host1._id, purpose: "Contract signing", visitDate: day(1), status: "pending" },
    { visitorId: visitors[2]._id, hostId: host2._id, purpose: "Interview", visitDate: day(1), status: "pending" },
    { visitorId: visitors[3]._id, hostId: host2._id, purpose: "Site visit", visitDate: day(2), status: "approved" },
    { visitorId: visitors[4]._id, hostId: admin._id, purpose: "Vendor demo", visitDate: day(3), status: "declined" },
  ]);

  console.log(`Created ${users.length} users, ${visitors.length} visitors and 5 appointments.`);
  console.log("Demo sign-ins (local only): see the comments in server/.env.example.");
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error("Seed failed:", (err as Error).message);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
