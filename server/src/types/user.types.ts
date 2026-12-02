//types/user.types.ts
export const USER_ROLES = ["admin", "receptionist", "host"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export interface IUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  role: UserRole;
  siteId?: string | null;
  isActive: boolean;
  isEmailVerified: boolean;
  tokenVersion: number;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
