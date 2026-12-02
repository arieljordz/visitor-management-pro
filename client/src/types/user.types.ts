export const USER_ROLES = ["admin", "receptionist", "host"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  receptionist: "Receptionist",
  host: "Host",
};

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  siteId?: string | null;
  isActive: boolean;
  isEmailVerified: boolean;
  /** Admin views only: invited but has not set a password yet. */
  invitePending?: boolean;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserHost {
  id: string;
  name: string;
  email: string;
}

export interface UserStatsOverview {
  totalUsers: number;
  active: number;
  inactive: number;
  admins: number;
  receptionists: number;
  hosts: number;
  pendingInvites: number;
}
