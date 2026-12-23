// pages/Dashboard.tsx
// Today at the site, from GET /dashboard/summary. Hosts see the same view limited to
// their own visitors. Refreshes every 30 seconds while the tab is visible.
import React from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  Inbox,
  Loader2,
  LogIn,
  UserX,
  type LucideIcon,
} from "lucide-react";
import InitialsTile from "@/components/common/InitialsTile";
import PageHeader from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import dashboardService from "@/services/dashboard.service";
import { canAccess, type PageKey } from "@/lib/access";
import { formatDateInZone, localDateKey, zoneLabel } from "@/lib/datetime";
import { VISIT_STATUS_VARIANT } from "@/lib/status";
import { cn } from "@/lib/utils";
import { VISIT_STATUS_LABELS, type Visit } from "@/types/visit.types";
import type { DashboardCounts } from "@/types/dashboard.types";

const REFRESH_MS = 30_000;

const nameOf = (v: Visit) =>
  v.visitorId?.fullname || `${v.visitorId?.firstname ?? ""} ${v.visitorId?.lastname ?? ""}`.trim() || "Visitor";

/** "9:25 AM" today, "Dec 22" on earlier days. */
const shortTime = (iso: string, timeZone: string) =>
  localDateKey(new Date(iso), timeZone) === localDateKey(new Date(), timeZone)
    ? timeOnly(iso, timeZone)
    : new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(new Date(iso));

const timeOnly = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

interface Stat {
  key: keyof DashboardCounts;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Where the number leads, if the viewer may open it. */
  link?: { to: string; page: PageKey };
}

const STATS: Stat[] = [
  { key: "expectedToday", label: "Expected today", hint: "Not arrived yet", icon: CalendarClock, link: { to: "/front-desk", page: "frontDesk" } },
  { key: "checkedInToday", label: "Checked in today", hint: "Arrivals since midnight", icon: LogIn },
  { key: "noShowsThisWeek", label: "No-shows this week", hint: "Since Monday", icon: UserX, link: { to: "/reports", page: "reports" } },
  { key: "pendingApprovals", label: "Pending approvals", hint: "Appointment requests", icon: Inbox, link: { to: "/appointments", page: "appointments" } },
];

/** Links when there is somewhere the viewer may go; a plain box otherwise. */
const MaybeLink: React.FC<{ to?: string; className?: string; children: React.ReactNode }> = ({ to, className, children }) =>
  to ? (
    <Link
      to={to}
      className={cn(
        "transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );

const StatCard: React.FC<{ stat: Stat; value: number; to?: string }> = ({ stat, value, to }) => (
  <MaybeLink to={to} className="flex min-w-0 flex-col justify-between gap-3 rounded-lg border bg-card p-4">
    <div className="flex justify-between gap-2 text-sm text-muted-foreground">
      <span>{stat.label}</span>
      <stat.icon className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden />
    </div>
    <div>
      <p className="font-display text-3xl font-semibold leading-none tabular-nums" data-testid={`stat-${stat.key}`}>
        {value}
      </p>
      <p className="mt-1.5 text-xs text-muted-foreground max-sm:hidden">{stat.hint}</p>
    </div>
  </MaybeLink>
);

const MAX_TILES = 6;

/** The number the front desk needs most: who is in the building. */
const OnSiteHero: React.FC<{ count: number; here: Visit[]; to?: string }> = ({ count, here, to }) => (
  <MaybeLink to={to} className="flex min-w-0 flex-col justify-between gap-5 rounded-lg bg-card p-[1.125rem] shadow-highlight md:p-6">
    <div className="flex items-center gap-2.5 font-semibold">
      <span aria-hidden className="h-2.5 w-2.5 animate-live rounded-full bg-live" />
      <span>On site now</span>
    </div>
    <div className="flex items-end justify-between gap-5">
      <p
        className="font-display text-[5.5rem] font-bold leading-[0.8] tabular-nums text-live text-glow md:text-[8rem]"
        data-testid="stat-onSiteNow"
      >
        {count}
      </p>
      {here.length > 0 && (
        <div className="flex flex-wrap justify-end gap-2">
          {here.slice(0, MAX_TILES).map((v) => (
            <InitialsTile key={v.id} name={nameOf(v)} labelled className="md:h-11 md:w-11" />
          ))}
          {/* Only the latest arrivals are known here; the rest are a number. */}
          {count > Math.min(here.length, MAX_TILES) && (
            <span className="flex h-10 items-center px-1 text-sm text-muted-foreground md:h-11">
              +{count - Math.min(here.length, MAX_TILES)} more
            </span>
          )}
        </div>
      )}
    </div>
    <p className="text-sm text-muted-foreground">{to ? "See who is here" : "Checked in, not yet out"}</p>
  </MaybeLink>
);

const VisitRow: React.FC<{ visit: Visit; when: string; showHost: boolean; status?: boolean }> = ({
  visit,
  when,
  showHost,
  status,
}) => {
  const detail = showHost ? `for ${visit.hostId?.name ?? "—"}` : visit.purpose;
  return (
    <li className="flex items-center gap-3 py-3">
      <InitialsTile name={nameOf(visit)} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{nameOf(visit)}</p>
        <p className="text-sm text-muted-foreground sm:truncate">
          {[visit.visitorId?.company, detail].filter(Boolean).join(", ")}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3 max-sm:flex-col max-sm:items-end max-sm:gap-1">
        {status && <Badge variant={VISIT_STATUS_VARIANT[visit.status]}>{VISIT_STATUS_LABELS[visit.status]}</Badge>}
        <span className="text-sm tabular-nums text-muted-foreground">{when}</span>
      </div>
    </li>
  );
};

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const role = user?.role;
  const { data, isLoading, isError, isFetching, refetch } = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: dashboardService.summary,
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
  });

  const isHost = data?.scope === "host";
  const tz = data?.timezone ?? "UTC";
  // Receptionists don't approve requests, so that number is noise for them.
  const stats = STATS.filter((s) => s.key !== "pendingApprovals" || role !== "receptionist");

  return (
    <div className="space-y-4 p-4 md:space-y-6 md:p-6">
      <PageHeader
        title="Dashboard"
        description={
          data
            ? `${isHost ? "Your visitors" : "The site"} on ${formatDateInZone(new Date(), tz)} (${zoneLabel(tz)}).`
            : "Today at a glance."
        }
      />

      {isLoading ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading today's numbers…
        </p>
      ) : isError || !data ? (
        <Card>
          <CardContent className="flex items-center justify-between gap-3 p-5">
            <p className="text-sm text-destructive">Couldn't load the dashboard.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-3 md:gap-4 lg:grid-cols-2 lg:gap-6 [&>*]:min-w-0">
            <OnSiteHero
              count={data.counts.onSiteNow}
              here={data.recentCheckIns.filter((v) => v.status === "checked_in")}
              to={canAccess(role, "onSite") ? "/on-site" : undefined}
            />
            {/* With three stats (receptionists) the last one takes the full row. */}
            <div className="grid grid-cols-2 gap-3 md:gap-4 [&>*:last-child:nth-child(odd)]:col-span-2">
              {stats.map((stat) => (
                <StatCard
                  key={stat.key}
                  stat={stat}
                  value={data.counts[stat.key]}
                  to={stat.link && canAccess(role, stat.link.page) ? stat.link.to : undefined}
                />
              ))}
            </div>
          </div>

          <div className="grid items-start gap-3 md:gap-4 lg:grid-cols-2 lg:gap-6 [&>*]:min-w-0">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 pb-2 md:px-6">
                <CardTitle className="text-lg">Still expected today</CardTitle>
                {canAccess(role, "frontDesk") && (
                  <Button variant="link" size="sm" className="px-0 max-lg:h-11" asChild>
                    <Link to="/front-desk">Front desk</Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
                {data.expectedToday.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">No one else is expected today.</p>
                ) : (
                  <ul className="divide-y border-t" aria-label="Expected today">
                    {data.expectedToday.map((v) => (
                      <VisitRow key={v.id} visit={v} showHost={!isHost} when={v.expectedAt ? timeOnly(v.expectedAt, tz) : ""} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 pb-2 md:px-6">
                <CardTitle className="text-lg">
                  Recent check-ins
                  {isFetching && <Loader2 className="ml-2 inline h-4 w-4 animate-spin text-muted-foreground" aria-label="Refreshing" />}
                </CardTitle>
                {canAccess(role, "onSite") && (
                  <Button variant="link" size="sm" className="px-0 max-lg:h-11" asChild>
                    <Link to="/on-site">On site</Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
                {data.recentCheckIns.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">No check-ins yet.</p>
                ) : (
                  <ul className="divide-y border-t" aria-label="Recent check-ins">
                    {data.recentCheckIns.map((v) => (
                      <VisitRow
                        key={v.id}
                        visit={v}
                        showHost={!isHost}
                        status
                        when={v.checkInAt ? shortTime(v.checkInAt, tz) : ""}
                      />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
};

export default Dashboard;
