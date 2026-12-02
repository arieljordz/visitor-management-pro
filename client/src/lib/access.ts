// lib/access.ts
// Which roles may open each page. Routes and the sidebar both read this, and it
// mirrors the server's restrictTo rules (see docs/ARCHITECTURE.md).
import type { UserRole } from "@/types/user.types";

export const ALL_ROLES: readonly UserRole[] = ["admin", "receptionist", "host"];

export const PAGE_ROLES = {
  dashboard: ALL_ROLES,
  appointments: ALL_ROLES,
  settings: ALL_ROLES,
  frontDesk: ["admin", "receptionist"],
  onSite: ["admin", "receptionist"],
  visitors: ["admin", "receptionist"],
  reports: ["admin", "receptionist"],
  users: ["admin"],
  // Removed in Phase 6.
  analytics: ["admin"],
} as const satisfies Record<string, readonly UserRole[]>;

export type PageKey = keyof typeof PAGE_ROLES;

export const canAccess = (role: UserRole | undefined, page: PageKey): boolean =>
  !!role && (PAGE_ROLES[page] as readonly UserRole[]).includes(role);
