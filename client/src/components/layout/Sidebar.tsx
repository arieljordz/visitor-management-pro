import React from "react";
import { NavLink } from "react-router-dom";
import { Building2 } from "lucide-react";
import { useSidebar } from "@/contexts/SidebarContext";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { navItemsFor } from "./navigation";

/** Tablets and desktops: an icon rail or the full menu. Phones use MobileNav instead. */
const Sidebar: React.FC = () => {
  const { expanded } = useSidebar();
  const { user } = useAuth();

  return (
    <aside
      id="app-sidebar"
      className={cn(
        "fixed left-0 top-0 z-40 flex h-dvh flex-col border-r bg-card transition-[width] duration-300 ease-in-out",
        "pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]",
        expanded ? "w-60" : "w-16",
      )}
    >
      <div className={cn("flex h-16 shrink-0 items-center", expanded ? "px-6" : "justify-center")}>
        <Building2 className="h-7 w-7 shrink-0 text-primary" aria-hidden />
        {expanded && <span className="ml-3 truncate font-display text-lg font-semibold">VMS Pro</span>}
      </div>

      <nav aria-label="Main navigation" className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-2">
        <ul className="space-y-1">
          {navItemsFor(user?.role).map((item) => (
            <li key={item.id}>
              <NavLink
                to={item.path}
                title={expanded ? undefined : item.label}
                aria-label={expanded ? undefined : item.label}
                className={({ isActive }) =>
                  cn(
                    "flex min-h-11 items-center rounded-md text-sm font-medium transition-colors",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    expanded ? "gap-3 px-3" : "justify-center",
                    isActive
                      ? "bg-primary/10 text-primary dark:bg-primary/15"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )
                }
              >
                <item.icon className="h-5 w-5 shrink-0" aria-hidden />
                {expanded && <span className="truncate">{item.label}</span>}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
};

export default Sidebar;
