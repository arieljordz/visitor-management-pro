// services/user.service.ts
// Accounts: admin management and the signed-in user's own profile. Users are deactivated,
// never deleted, because visits and appointments refer to them.
import Appointment from "../models/Appointment.model";
import Visit from "../models/Visit.model";
import User, { IUserDocument } from "../models/User.model";
import UserToken from "../models/UserToken.model";
import { AppError } from "../middleware/error.middleware";
import { env } from "../config/env";
import { buildPageMeta, escapeRegex } from "../utils/helpers";
import type { ListQuery } from "../utils/validators";
import type { AuthUser } from "../types/auth.types";
import type { UserRole } from "../types/user.types";
import { issueToken, TOKEN_TTL } from "./userToken.service";
import { sendEmail } from "./email";
import { requireSiteId } from "./site.service";
import { inviteEmail } from "./email/templates";

export type UserListQuery = ListQuery & { role?: UserRole; isActive?: boolean };

/** Admin view of a user. Needs the password field loaded to tell if the invite is pending. */
export const toAdminDto = (user: IUserDocument) => ({ ...user.toJSON(), invitePending: !user.password });

const notFound = () => new AppError("User not found", 404);
const emailInUse = () => new AppError("Email already in use", 409, [{ field: "email", message: "Already in use" }]);

/** Admins see everyone; receptionists only active hosts, for the host picker. */
export const listUsers = async (q: UserListQuery, viewer: AuthUser) => {
  const filter: Record<string, unknown> = {};

  // Receptionists may only list active hosts (the host picker).
  if (viewer.role === "receptionist") {
    if (q.role !== "host") throw new AppError("You do not have permission to perform this action", 403);
    filter.isActive = true;
  } else if (q.isActive !== undefined) {
    filter.isActive = q.isActive;
  }
  if (q.role) filter.role = q.role;

  const term = q.search ?? q.q;
  if (term) {
    const rx = { $regex: escapeRegex(term), $options: "i" };
    filter.$or = [{ name: rx }, { email: rx }];
  }

  const [total, users] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .select(viewer.role === "admin" ? "+password" : "")
      .sort({ [q.sortColumn]: q.sortOrder === "asc" ? 1 : -1, _id: 1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit),
  ]);

  const items =
    viewer.role === "admin"
      ? users.map(toAdminDto)
      : users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role }));

  return { items, meta: buildPageMeta(q.page, q.limit, total) };
};

/** Loads the password hash too (needed for `invitePending`); toJSON always removes it. */
export const getUser = async (id: string): Promise<IUserDocument> => {
  const user = await User.findById(id).select("+password");
  if (!user) throw notFound();
  return user;
};

const sendInvite = async (user: IUserDocument, invitedBy: string) => {
  const raw = await issueToken(user.id, "invite");
  void sendEmail(
    inviteEmail({
      to: user.email,
      name: user.name,
      invitedBy,
      role: user.role,
      link: `${env.APP_URL}/accept-invite/${raw}`,
      expiresInHours: TOKEN_TTL.invite / 3_600_000,
    }),
  );
};

/** Creates the account without a password and emails a link to set one. */
export const inviteUser = async (input: { name: string; email: string; role: UserRole }, admin: AuthUser) => {
  if (await User.exists({ email: input.email })) throw emailInUse();
  const siteId = requireSiteId(admin);
  const user = await User.create({ ...input, siteId, isActive: true, isEmailVerified: false });
  await sendInvite(user, admin.name);
  return user;
};

/** Sends a new link; the previous one stops working. */
export const resendInvite = async (id: string, admin: AuthUser) => {
  const user = await getUser(id);
  if (!user.isActive) throw new AppError("Reactivate this user before resending the invite", 400);
  if (user.password) throw new AppError("This user has already accepted the invite", 400);
  await sendInvite(user, admin.name);
  return user;
};

/** Guards so an admin cannot lock everyone (or themselves) out. */
const assertNotLastAdmin = async (user: IUserDocument) => {
  if (user.role !== "admin" || !user.isActive) return;
  const otherAdmins = await User.countDocuments({ role: "admin", isActive: true, _id: { $ne: user._id } });
  if (otherAdmins === 0) throw new AppError("There must be at least one active admin", 400);
};

/** Admin edit of name, email and role, with the last-admin guards. */
export const updateUser = async (
  id: string,
  input: Partial<{ name: string; email: string; role: UserRole }>,
  admin: AuthUser,
) => {
  const user = await getUser(id);
  if (input.email && input.email !== user.email && (await User.exists({ email: input.email, _id: { $ne: id } }))) {
    throw emailInUse();
  }
  if (input.role && input.role !== user.role) {
    if (user.id === admin.id) throw new AppError("You cannot change your own role", 400);
    await assertNotLastAdmin(user);
  }
  user.set(input);
  await user.save();
  return user;
};

/** What a host still has waiting: visitors who will arrive, and requests nobody else is told about. */
const openWork = async (hostId: unknown) => {
  const [upcomingVisits, pendingRequests] = await Promise.all([
    Visit.countDocuments({ hostId, status: "expected" }),
    Appointment.countDocuments({ hostId, status: "pending" }),
  ]);
  return { upcomingVisits, pendingRequests };
};

/**
 * Deactivating never waits for a host's visits to be sorted out, because access may have to
 * end at once. `openWork` (deactivation only) tells the admin what is left to reassign or cancel.
 */
export const setUserStatus = async (id: string, isActive: boolean, admin: AuthUser) => {
  const user = await getUser(id);
  if (!isActive) {
    if (user.id === admin.id) throw new AppError("You cannot deactivate your own account", 400);
    await assertNotLastAdmin(user);
    // Deactivation also cancels any open invite.
    await UserToken.deleteMany({ userId: user._id, usedAt: { $exists: false } });
  }
  user.isActive = isActive;
  await user.save();
  return { user, openWork: isActive ? undefined : await openWork(user._id) };
};

// ---------------- Current user ----------------

/** A user's own name and avatar. Email and role are for admins to change. */
export const updateMe = async (userId: string, input: Partial<{ name: string; avatar: string }>) => {
  const user = await getUser(userId);
  user.set(input);
  await user.save();
  return user;
};

/** Changing the password bumps tokenVersion: every other session is signed out. */
export const changeMyPassword = async (userId: string, currentPassword: string, newPassword: string) => {
  const user = await User.findById(userId).select("+password");
  if (!user) throw notFound();
  if (!(await user.comparePassword(currentPassword))) {
    throw new AppError("Current password is incorrect", 400, [
      { field: "body.currentPassword", message: "Current password is incorrect" },
    ]);
  }
  user.password = newPassword;
  user.tokenVersion += 1;
  await user.save();
  return user;
};

/** Totals by role and status. */
export const userStats = async () => {
  const [overview] = await User.aggregate([
    {
      $group: {
        _id: null,
        totalUsers: { $sum: 1 },
        active: { $sum: { $cond: ["$isActive", 1, 0] } },
        inactive: { $sum: { $cond: ["$isActive", 0, 1] } },
        admins: { $sum: { $cond: [{ $eq: ["$role", "admin"] }, 1, 0] } },
        receptionists: { $sum: { $cond: [{ $eq: ["$role", "receptionist"] }, 1, 0] } },
        hosts: { $sum: { $cond: [{ $eq: ["$role", "host"] }, 1, 0] } },
        pendingInvites: { $sum: { $cond: [{ $ifNull: ["$password", false] }, 0, 1] } },
      },
    },
    { $project: { _id: 0 } },
  ]);
  return {
    overview: overview ?? {
      totalUsers: 0,
      active: 0,
      inactive: 0,
      admins: 0,
      receptionists: 0,
      hosts: 0,
      pendingInvites: 0,
    },
  };
};
