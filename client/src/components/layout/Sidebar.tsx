import React, { useEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  Building2,
  CalendarDays,
  Contact,
  FileText,
  LayoutDashboard,
  ScanLine,
  Settings,
  UserCheck,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { useSidebar } from "@/contexts/SidebarContext";
import { useAuth } from "@/contexts/AuthContext";
import { canAccess, type PageKey } from "@/lib/access";
import { cn } from "@/lib/utils";

interface MenuItem {
  id: PageKey;
  label: string;
  icon: LucideIcon;
  path: string;
}

const menuItems: MenuItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, path: "/dashboard" },
  { id: "frontDesk", label: "Front Desk", icon: ScanLine, path: "/front-desk" },
  { id: "onSite", label: "On Site", icon: UserCheck, path: "/on-site" },
  { id: "appointments", label: "Appointments", icon: CalendarDays, path: "/appointments" },
  { id: "visitors", label: "Visitors", icon: Contact, path: "/visitors" },
  { id: "users", label: "Users", icon: Users, path: "/users" },
  { id: "reports", label: "Reports", icon: FileText, path: "/reports" },
  { id: "settings", label: "Settings", icon: Settings, path: "/settings" },
];

const Sidebar: React.FC = () => {
  const { isMobile, mobileOpen, expanded, closeMobile } = useSidebar();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navRef = useRef<HTMLElement>(null);
  const visibleItems = menuItems.filter((item) => canAccess(user?.role, item.id));

  // The phone drawer always shows labels; the tablet/desktop rail only when expanded.
  const showLabels = isMobile || expanded;
  const drawerOpen = isMobile && mobileOpen;

  // Close the drawer after navigating.
  useEffect(() => {
    closeMobile();
  }, [pathname, closeMobile]);

  // While the drawer is open: Esc closes it, the page behind does not scroll,
  // and focus moves into it.
  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeMobile();
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    navRef.current?.querySelector<HTMLElement>("a")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [drawerOpen, closeMobile]);

  return (
    <>
      {isMobile && (
        <div
          aria-hidden
          data-testid="sidebar-overlay"
          className={cn(
            "fixed inset-0 z-40 bg-black/50 transition-opacity",
            drawerOpen ? "visible opacity-100" : "invisible opacity-0",
          )}
          onClick={closeMobile}
        />
      )}

      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        role={isMobile ? "dialog" : undefined}
        aria-modal={drawerOpen || undefined}
        aria-hidden={isMobile && !drawerOpen ? true : undefined}
        className={cn(
          "fixed left-0 top-0 h-dvh bg-admin-sidebar transition-all duration-300 ease-in-out",
          "pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]",
          isMobile
            ? cn("z-50 w-72 max-w-[85vw]", drawerOpen ? "visible translate-x-0 shadow-xl" : "invisible -translate-x-full")
            : cn("z-40 translate-x-0", expanded ? "w-64" : "w-16"),
        )}
      >
        <div className="flex h-full flex-col">
          {/* Brand */}
          <div
            className={cn(
              "flex h-16 items-center border-b border-admin-sidebar-hover px-4",
              showLabels ? "justify-between" : "justify-center",
            )}
          >
            <div className="flex min-w-0 items-center">
              <Building2 className="h-8 w-8 shrink-0 text-indigo-600" aria-hidden />
              {showLabels && (
                <span className="ml-3 truncate text-lg font-semibold text-admin-sidebar-foreground">VMS Pro</span>
              )}
            </div>
            {isMobile && (
              <button
                type="button"
                onClick={closeMobile}
                aria-label="Close menu"
                className="-mr-2 flex h-11 w-11 items-center justify-center rounded-md text-admin-sidebar-foreground hover:bg-admin-sidebar-hover"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>

          {/* Navigation */}
          <nav ref={navRef} className="flex-1 overflow-y-auto px-3 py-4">
            <ul className="space-y-1 md:space-y-2">
              {visibleItems.map((item) => (
                <li key={item.id}>
                  <NavLink
                    to={item.path}
                    // Also closes when tapping the page you're already on (no pathname change).
                    onClick={closeMobile}
                    title={showLabels ? undefined : item.label}
                    aria-label={showLabels ? undefined : item.label}
                    className={({ isActive }) =>
                      cn(
                        "flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-200 md:min-h-10",
                        isActive
                          ? "bg-admin-sidebar-active text-white"
                          : "text-admin-sidebar-foreground hover:bg-admin-sidebar-hover",
                      )
                    }
                  >
                    <item.icon className={cn("h-5 w-5 shrink-0", showLabels ? "mr-3" : "mx-auto")} aria-hidden />
                    {showLabels && <span className="truncate">{item.label}</span>}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          {showLabels && (
            <div className="border-t border-admin-sidebar-hover p-4">
              <div className="text-xs text-admin-sidebar-foreground opacity-75">Visitor Management Pro</div>
            </div>
          )}
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
