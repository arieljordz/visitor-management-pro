// services/bootstrap.service.ts
// The first admin of a fresh deployment, created by `npm run create-admin`.
// The admin gets an invite link (no password is ever typed into the script) and sets
// their own password in the app. Refuses once an active admin exists: from then on,
// admins invite people from the Users page.
import User from "../models/User.model";
import { env } from "../config/env";
import { AppError } from "../middleware/error.middleware";
import { getEmailProvider } from "./email";
import { inviteEmail } from "./email/templates";
import { ensureDefaultSite } from "./site.service";
import { issueToken, TOKEN_TTL } from "./userToken.service";
import { isValidTimeZone } from "../utils/timezone";

export interface BootstrapAdminInput {
  email: string;
  name: string;
  /** Used only when no site exists yet. */
  siteName?: string;
  timezone?: string;
}

export const bootstrapAdmin = async (input: BootstrapAdminInput) => {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AppError("Enter a valid email address", 400);
  if (!name) throw new AppError("Enter a name", 400);
  if (input.timezone && !isValidTimeZone(input.timezone)) throw new AppError(`Unknown time zone "${input.timezone}"`, 400);

  if (await User.exists({ role: "admin", isActive: true })) {
    throw new AppError("An active admin already exists. Invite other people from the Users page instead.", 409);
  }
  if (await User.exists({ email })) throw new AppError("A user with that email already exists", 409);

  const { site, created: siteCreated } = await ensureDefaultSite({
    ...(input.siteName?.trim() ? { name: input.siteName.trim() } : {}),
    ...(input.timezone ? { timezone: input.timezone } : {}),
  });

  const user = await User.create({ name, email, role: "admin", siteId: site._id, isActive: true, isEmailVerified: false });
  const token = await issueToken(user.id, "invite");
  const link = `${env.APP_URL}/accept-invite/${token}`;

  // Awaited here (not fire-and-forget like in requests): the script must know whether
  // the email went out, or the new admin would have no way in.
  let delivered = true;
  try {
    await getEmailProvider().send(
      inviteEmail({
        to: email,
        name,
        invitedBy: "The Visitor Management Pro setup",
        role: "admin",
        link,
        expiresInHours: TOKEN_TTL.invite / 3_600_000,
      }),
    );
  } catch {
    delivered = false;
  }

  return { user, site, siteCreated, delivered, link };
};
