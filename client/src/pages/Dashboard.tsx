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
  UserCheck,
  UserX,
  type LucideIcon,
} from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import dashboardService from "@/services/dashboard.service";
import { canAccess, type PageKey } from "@/lib/access";
import { formatDateInZone, formatDateTime, zoneLabel } from "@/lib/datetime";
import { VISIT_STATUS_LABELS, type Visit } from "@/types/visit.types";
import type { DashboardCounts } from "@/types/dashboard.types";

const REFRESH_MS = 30_000;

const nameOf = (v: Visit) =>
  v.visitorId?.fullname || `${v.visitorId?.firstname ?? ""} ${v.visitorId?.lastname ?? ""}`.trim() || "Visitor";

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
  { key: "onSiteNow", label: "On site now", hint: "Checked in, not yet out", icon: UserCheck, link: { to: "/on-site", page: "onSite" } },
  { key: "expectedToday", label: "Expected today", hint: "Not arrived yet", icon: CalendarClock, link: { to: "/front-desk", page: "frontDesk" } },
  { key: "checkedInToday", label: "Checked in today", hint: "Arrivals since midnight", icon: LogIn },
  { key: "noShowsThisWeek", label: "No-shows this week", hint: "Since Monday", icon: UserX, link: { to: "/reports", page: "reports" } },
  { key: "pendingApprovals", label: "Pending approvals", hint: "Appointment requests", icon: Inbox, link: { to: "/appointments", page: "appointments" } },
];

const StatCard: React.FC<{ stat: Stat; value: number; linkable: boolean }> = ({ stat, value, linkable }) => {
  const Icon = stat.icon;
  const body = (
    <Card className={linkable ? "h-full transition-colors hover:bg-muted/50" : "h-full"}>
      <CardContent className="flex items-start justify-between gap-3 p-5">
        <div>
          <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
          <p className="mt-1 text-3xl font-semibold tabular-nums" data-testid={`stat-${stat.key}`}>
            {value}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">{stat.hint}</p>
        </div>
        <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
      </CardContent>
    </Card>
  );
  return linkable && stat.link ? (
    <Link to={stat.link.to} className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {body}
    </Link>
  ) : (
    body
  );
};

const VisitRow: React.FC<{ visit: Visit; when: string; showHost: boolean; status?: boolean }> = ({
  visit,
  when,
  showHost,
  status,
}) => (
  <li className="flex items-center justify-between gap-3 py-2.5">
    <div className="min-w-0">
      <p className="truncate font-medium">{nameOf(visit)}</p>
      <p className="truncate text-sm text-muted-foreground">
        {[visit.visitorId?.company, showHost ? `for ${visit.hostId?.name ?? "—"}` : visit.purpose].filter(Boolean).join(" · ")}
      </p>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      {status && (
        <Badge variant={visit.status === "checked_in" ? "default" : "secondary"}>{VISIT_STATUS_LABELS[visit.status]}</Badge>
      )}
      <span className="text-sm tabular-nums text-muted-foreground">{when}</span>
    </div>
  </li>
);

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
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {stats.map((stat) => (
              <StatCard
                key={stat.key}
                stat={stat}
                value={data.counts[stat.key]}
                linkable={!!stat.link && canAccess(role, stat.link.page)}
              />
            ))}
          </div>

          <div className="grid gap-4 md:gap-6 lg:grid-cols-2 [&>*]:min-w-0">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 md:p-6">
                <CardTitle className="text-lg">Still expected today</CardTitle>
                {canAccess(role, "frontDesk") && (
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/front-desk">Front desk</Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
                {data.expectedToday.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">No one else is expected today.</p>
                ) : (
                  <ul className="divide-y" aria-label="Expected today">
                    {data.expectedToday.map((v) => (
                      <VisitRow key={v.id} visit={v} showHost={!isHost} when={v.expectedAt ? timeOnly(v.expectedAt, tz) : ""} />
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 p-4 md:p-6">
                <CardTitle className="text-lg">
                  Recent check-ins
                  {isFetching && <Loader2 className="ml-2 inline h-4 w-4 animate-spin text-muted-foreground" aria-label="Refreshing" />}
                </CardTitle>
                {canAccess(role, "onSite") && (
                  <Button variant="ghost" size="sm" asChild>
                    <Link to="/on-site">On site</Link>
                  </Button>
                )}
              </CardHeader>
              <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
                {data.recentCheckIns.length === 0 ? (
                  <p className="py-4 text-center text-sm text-muted-foreground">No check-ins yet.</p>
                ) : (
                  <ul className="divide-y" aria-label="Recent check-ins">
                    {data.recentCheckIns.map((v) => (
                      <VisitRow
                        key={v.id}
                        visit={v}
                        showHost={!isHost}
                        status
                        when={v.checkInAt ? formatDateTime(v.checkInAt, tz) : ""}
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
