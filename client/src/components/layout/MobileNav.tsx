import React, { useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Ellipsis, type LucideIcon } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { phoneTabsFor } from "./navigation";

const tabClass = (active: boolean) =>
  cn(
    "flex h-16 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-md text-[0.6875rem] font-semibold",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    // Phones held sideways are short: one slim row instead of two.
    "[@media(max-height:480px)]:h-12 [@media(max-height:480px)]:flex-row",
    active ? "text-primary" : "text-muted-foreground",
  );

const TabIcon: React.FC<{ icon: LucideIcon; active: boolean }> = ({ icon: Icon, active }) => (
  <span className={cn("flex h-7 w-12 shrink-0 items-center justify-center rounded-full", active && "bg-primary/15")}>
    <Icon className="h-5 w-5" aria-hidden />
  </span>
);

/** Phones only: the main pages as bottom tabs, and the rest in a "More" sheet. */
const MobileNav: React.FC = () => {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const { tabs, more } = phoneTabsFor(user?.role);
  const inMore = more.some((item) => pathname.startsWith(item.path));

  return (
    <nav
      aria-label="Main navigation"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-card pb-[env(safe-area-inset-bottom)] pl-[max(0.25rem,env(safe-area-inset-left))] pr-[max(0.25rem,env(safe-area-inset-right))]"
    >
      {tabs.map((item) => (
        <NavLink key={item.id} to={item.path} className={({ isActive }) => tabClass(isActive)}>
          {({ isActive }) => (
            <>
              <TabIcon icon={item.icon} active={isActive} />
              <span className="max-w-full truncate">{item.label}</span>
            </>
          )}
        </NavLink>
      ))}

      {more.length > 0 && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger className={tabClass(inMore)}>
            <TabIcon icon={Ellipsis} active={inMore} />
            More
          </SheetTrigger>
          <SheetContent
            side="bottom"
            className="max-h-[85dvh] overflow-y-auto rounded-t-xl px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5"
          >
            <SheetHeader className="text-left">
              <SheetTitle>More</SheetTitle>
              <SheetDescription className="sr-only">Other pages you can open.</SheetDescription>
            </SheetHeader>
            <ul className="mt-3 divide-y border-t">
              {more.map((item) => {
                const active = pathname.startsWith(item.path);
                return (
                  <li key={item.id}>
                    <Link
                      to={item.path}
                      onClick={() => setOpen(false)}
                      aria-current={active ? "page" : undefined}
                      className={cn("flex min-h-[3.25rem] items-center gap-3.5 px-1 font-medium", active && "text-primary")}
                    >
                      <item.icon className="h-5 w-5 shrink-0" aria-hidden />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </SheetContent>
        </Sheet>
      )}
    </nav>
  );
};

export default MobileNav;
