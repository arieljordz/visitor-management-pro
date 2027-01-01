// scripts/sample-data.ts
// Adds (or removes) sample data on the database in MONGODB_URI, without touching anything else.
//   npm run sample-data             # add, after a confirmation
//   npm run sample-data -- --remove # delete only the sample data
//   add --yes to skip the confirmation
// See services/sampleData.service.ts for what it creates.
import mongoose from "mongoose";
import { createInterface } from "readline";
import { env } from "../config/env";
import { assertNoRestore } from "../services/backup/state";
import { addSampleData, removeSampleData, SAMPLE_DOMAIN } from "../services/sampleData.service";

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
  const remove = process.argv.includes("--remove");
  try {
    await mongoose.connect(env.MONGODB_URI);
    await assertNoRestore(mongoose.connection.db);
    const target = `${hostOf(env.MONGODB_URI)} (database "${mongoose.connection.name}")`;
    const ok = await confirm(
      remove
        ? `Delete all sample data (people at @${SAMPLE_DOMAIN} and their visits) on ${target}? [y/N] `
        : `Add sample hosts, visitors, appointments and visits to ${target}? Nothing is deleted and no email is sent. [y/N] `,
    );
    if (!ok) {
      console.log("Nothing was changed.");
      return;
    }
    if (remove) {
      const r = await removeSampleData();
      console.log(`Removed ${r.hosts} hosts, ${r.visitors} visitors, ${r.appointments} appointments and ${r.visits} visits.`);
    } else {
      const r = await addSampleData();
      console.log(
        `Added to "${r.siteName}" (${r.timezone}): ${r.hosts} hosts, ${r.visitors} visitors, ` +
          `${r.appointments} appointments and ${r.visits} visits.`,
      );
      console.log(`Sample hosts cannot sign in (no password). Remove it all later with: npm run sample-data -- --remove`);
    }
  } catch (err) {
    console.error(`Failed: ${(err as Error).message}`);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

void main();
