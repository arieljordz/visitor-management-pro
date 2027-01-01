// scripts/demo-accounts.ts
// Creates the shared test accounts shown on the login page (DEMO_ACCOUNTS in client/src/config.ts)
// on the database in MONGODB_URI.
//   npm run demo-accounts          # asks first, naming the database
//   add --yes to skip the confirmation
// It only creates: an email that already exists is left as it is, and no email is sent.
// Anyone who sees the login page can sign in with these, so prefer a database without real data.
import { readFileSync } from "fs";
import path from "path";
import mongoose from "mongoose";
import { createInterface } from "readline";
import { env } from "../config/env";
import Site from "../models/Site.model";
import User from "../models/User.model";
import { assertNoRestore } from "../services/backup/state";
import type { UserRole } from "../types/user.types";

/** The role name on the login page → the app's role. */
const APP_ROLES: Record<string, UserRole> = { Visitor: "host", Staff: "receptionist", Admin: "admin" };

/** Read from the client's list, so the passwords are written down in one place only. */
const readAccounts = () => {
  const source = readFileSync(path.resolve(__dirname, "../../../client/src/config.ts"), "utf8");
  const entry = /\{\s*role: "([^"]+)",\s*email: "([^"]+)",\s*password: "([^"]+)",?\s*\}/g;
  return [...source.matchAll(entry)].map(([, label, email, password]) => {
    const role = APP_ROLES[label];
    if (!role) throw new Error(`No app role is set for "${label}"`);
    return { label, role, email, password };
  });
};

const hostOf = (uri: string) => uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];

const confirm = async (question: string) => {
  if (process.argv.includes("--yes")) return true;
  const rl = createInterface({ input: process.stdin, terminal: false });
  process.stdout.write(question);
  const line = (await rl[Symbol.asyncIterator]().next()).value;
  rl.close();
  return /^y(es)?$/i.test(String(line ?? "").trim());
};

async function main() {
  try {
    const accounts = readAccounts();
    if (accounts.length === 0) throw new Error("DEMO_ACCOUNTS in client/src/config.ts is empty");

    // Asked before connecting, so "no" never touches the database.
    const list = accounts.map((a) => `${a.email} (${a.role})`).join(", ");
    if (!(await confirm(`Create ${list} on ${hostOf(env.MONGODB_URI)}? Their passwords are public. [y/N] `))) {
      console.log("Nothing was changed.");
      return;
    }

    await mongoose.connect(env.MONGODB_URI);
    await assertNoRestore(mongoose.connection.db);
    const site = await Site.findOne().sort({ createdAt: 1 });
    if (!site) throw new Error("No site yet. Run create-admin first.");

    for (const { label, role, email, password } of accounts) {
      if (await User.exists({ email })) {
        console.log(`Skipped ${email}: it already exists.`);
        continue;
      }
      // create() runs the pre-save hook, so the password is hashed.
      await User.create({ name: `Demo ${label}`, email, password, role, siteId: site._id, isActive: true, isEmailVerified: true });
      console.log(`Created ${email} (${role}).`);
    }
  } catch (err) {
    console.error(`Failed: ${(err as Error).message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void main();
