// scripts/create-admin.ts
// Creates the first admin of a deployment and emails them an invite to set their password.
//   npm run create-admin                                   # asks for everything
//   npm run create-admin -- --email=a@b.com --name="Ann" --site="Head Office" --timezone=Asia/Manila
// Uses MONGODB_URI, APP_URL and the email settings from the environment (server/.env),
// so point those at production before running it. It never deletes anything, and it
// refuses once an active admin exists.
import mongoose from "mongoose";
import { createInterface } from "readline";
import { env } from "../config/env";
import Site from "../models/Site.model";
import { bootstrapAdmin } from "../services/bootstrap.service";
import { assertNoRestore } from "../services/backup/state";
import { TOKEN_TTL } from "../services/userToken.service";
import { isValidTimeZone } from "../utils/timezone";

const arg = (name: string) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : undefined;
};

/** Host name only, never the credentials. */
const hostOf = (uri: string) => uri.replace(/^mongodb(\+srv)?:\/\/([^@/]*@)?/, "").split(/[/?]/)[0];

async function main() {
  // Lines are read from the stream (not rl.question), so answers piped in all at once work too.
  const rl = createInterface({ input: process.stdin, terminal: false });
  const lines = rl[Symbol.asyncIterator]();
  const ask = async (question: string, preset?: string) => {
    if (preset !== undefined) return preset;
    process.stdout.write(question);
    const next = await lines.next();
    return next.done ? "" : String(next.value).trim();
  };

  try {
    await mongoose.connect(env.MONGODB_URI);
    await assertNoRestore(mongoose.connection.db);
    console.log(`Database: ${hostOf(env.MONGODB_URI)}`);
    console.log(`Invite links will point to: ${env.APP_URL}`);
    console.log(`Email provider: ${env.EMAIL_PROVIDER}${env.EMAIL_PROVIDER === "console" ? " (the email is only printed here)" : ""}`);
    if (/localhost|127\.0\.0\.1/.test(env.APP_URL) && !/localhost|127\.0\.0\.1/.test(hostOf(env.MONGODB_URI))) {
      console.warn("Warning: APP_URL is a localhost address but the database is remote. Set APP_URL to the production web address.");
    }

    const email = await ask("Admin email: ", arg("email"));
    const name = await ask("Admin name: ", arg("name"));

    let siteName: string | undefined;
    let timezone: string | undefined;
    if (!(await Site.exists({}))) {
      siteName = (await ask("Site name [Main Office]: ", arg("site"))) || undefined;
      for (;;) {
        timezone = (await ask("Site time zone, IANA name such as Asia/Manila [UTC]: ", arg("timezone"))) || "UTC";
        if (isValidTimeZone(timezone)) break;
        console.log(`"${timezone}" is not a time zone this server knows.`);
        if (arg("timezone")) throw new Error("Pass a valid --timezone");
      }
    }

    const confirm = process.argv.includes("--yes") ? "y" : await ask(`Create admin "${name}" <${email}> on ${hostOf(env.MONGODB_URI)}? [y/N] `);
    if (!/^y(es)?$/i.test(confirm)) {
      console.log("Nothing was changed.");
      return;
    }

    const result = await bootstrapAdmin({ email, name, siteName, timezone });
    if (result.siteCreated) console.log(`Created site "${result.site.name}" (${result.site.timezone}).`);
    console.log(`Created admin ${email}.`);
    if (result.delivered) {
      console.log(`Invite sent. The link works once and expires in ${TOKEN_TTL.invite / 3_600_000} hours.`);
    } else {
      // The only way in for the first admin, so show it this once instead of leaving them locked out.
      console.log("The invite email could NOT be sent. Give this one-time link to the admin privately:");
      console.log(result.link);
    }
  } catch (err) {
    console.error(`Failed: ${(err as Error).message}`);
    process.exitCode = 1;
  } finally {
    rl.close();
    await mongoose.disconnect();
  }
}

void main();
