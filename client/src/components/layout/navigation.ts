// components/layout/navigation.ts
// The app's pages, shared by the sidebar (md and up) and the phone tab bar.
import {
  CalendarDays,
  Contact,
  DatabaseBackup,
  FileText,
  LayoutDashboard,
  ScanLine,
  Settings,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { canAccess, type PageKey } from "@/lib/access";
import type { UserRole } from "@/types/user.types";

export interface NavItem {
  id: PageKey;
  label: string;
  icon: LucideIcon;
  path: string;
}

/** In order of use: the first four get a phone tab. */
const NAV_ITEMS: NavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
  { id: "frontDesk", label: "Front Desk", icon: ScanLine, path: "/front-desk" },
  { id: "onSite", label: "On Site", icon: UserCheck, path: "/on-site" },
  { id: "appointments", label: "Appointments", icon: CalendarDays, path: "/appointments" },
  { id: "visitors", label: "Visitors", icon: Contact, path: "/visitors" },
  { id: "users", label: "Users", icon: Users, path: "/users" },
  { id: "reports", label: "Reports", icon: FileText, path: "/reports" },
  { id: "backup", label: "Backup", icon: DatabaseBackup, path: "/backup" },
  { id: "settings", label: "Settings", icon: Settings, path: "/settings" },
];

const MAX_TABS = 5;

export const navItemsFor = (role: UserRole | undefined) => NAV_ITEMS.filter((item) => canAccess(role, item.id));

/** Everything fits in the bar for hosts; other roles get four tabs and a "More" sheet. */
export const phoneTabsFor = (role: UserRole | undefined): { tabs: NavItem[]; more: NavItem[] } => {
  const items = navItemsFor(role);
  if (items.length <= MAX_TABS) return { tabs: items, more: [] };
  return { tabs: items.slice(0, MAX_TABS - 1), more: items.slice(MAX_TABS - 1) };
};
