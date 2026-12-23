// pages/OnSite.tsx
// Everyone checked in at the site right now. Refreshes every 15 seconds.
import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, LogOut, Printer, ScanLine, Search } from "lucide-react";
import InitialsTile from "@/components/common/InitialsTile";
import PageHeader from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import visitsService from "@/services/visits.service";
import { useSite } from "@/hooks/useSite";
import { useIsMobile } from "@/hooks/useMobile";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import type { Visit } from "@/types/visit.types";

const REFRESH_MS = 15_000;

const nameOf = (v: Visit) => v.visitorId?.fullname || `${v.visitorId?.firstname ?? ""} ${v.visitorId?.lastname ?? ""}`.trim();

/** "2h 05m" since check-in. */
const duration = (from: string, now: number) => {
  const mins = Math.max(0, Math.floor((now - new Date(from).getTime()) / 60_000));
  const h = Math.floor(mins / 60);
  return h ? `${h}h ${String(mins % 60).padStart(2, "0")}m` : `${mins}m`;
};

const OnSite: React.FC = () => {
  const queryClient = useQueryClient();
  const { timezone } = useSite();
  const isMobile = useIsMobile();
  const [filter, setFilter] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data, isLoading, isError, dataUpdatedAt, isFetching } = useQuery({
    queryKey: ["visits", "on-site"],
    queryFn: visitsService.onSite,
    refetchInterval: REFRESH_MS,
    refetchIntervalInBackground: false,
  });

  const rows = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return data ?? [];
    return (data ?? []).filter((v) =>
      [nameOf(v), v.visitorId?.company, v.hostId?.name, v.purpose].some((s) => s?.toLowerCase().includes(term)),
    );
  }, [data, filter]);

  const checkOut = async (visit: Visit) => {
    setBusyId(visit.id);
    try {
      await visitsService.checkOut(visit.id);
      toast.success(`${nameOf(visit)} checked out.`);
    } catch (err) {
      toast.error(errorMessage(err, "Check-out failed."));
    } finally {
      setBusyId(null);
      queryClient.invalidateQueries({ queryKey: ["visits"] });
    }
  };

  return (
    <div className="space-y-4 p-4 md:space-y-6 md:p-6">
      <PageHeader title="On Site" description="Everyone checked in right now. The list refreshes every 15 seconds." />

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 p-4 md:p-6">
          <CardTitle className="text-lg">
            <span aria-hidden className="mr-2.5 inline-block h-2.5 w-2.5 animate-live rounded-full bg-live" />
            On site now {data && <span className="text-muted-foreground">({data.length})</span>}
            {isFetching && <Loader2 className="ml-2 inline h-4 w-4 animate-spin text-muted-foreground" aria-label="Refreshing" />}
          </CardTitle>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-auto">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter by name, company, host…"
                aria-label="Filter the on-site list"
                className="w-full pl-8 sm:w-64"
              />
            </div>
            <Button variant="outline" asChild className="w-full sm:w-auto">
              <Link to="/front-desk">
                <ScanLine className="mr-1 h-4 w-4" /> Scan to check out
              </Link>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          {isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : isError ? (
            <p className="text-sm text-destructive">Couldn't load the on-site list.</p>
          ) : rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {data?.length ? "No one on site matches the filter." : "No one is checked in."}
            </p>
          ) : isMobile ? (
            <ul className="space-y-3">
              {rows.map((v) => (
                <li key={v.id}>
                  <article className="rounded-lg border bg-background p-3" aria-label={nameOf(v)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="truncate font-medium">{nameOf(v)}</h4>
                      {v.type === "walk_in" && <Badge variant="outline">Walk-in</Badge>}
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {[v.visitorId?.company, v.hostId?.name && `Host: ${v.hostId.name}`].filter(Boolean).join(" · ") || "-"}
                    </p>
                    {v.purpose && <p className="line-clamp-2 text-sm text-muted-foreground">{v.purpose}</p>}
                    {v.checkInAt && (
                      <p className="text-sm">
                        In since {formatDateTime(v.checkInAt, timezone)}
                        <span className="text-muted-foreground"> · {duration(v.checkInAt, dataUpdatedAt || Date.now())}</span>
                      </p>
                    )}
                    <div className="mt-3 flex gap-2">
                      <Button
                        className="h-11 flex-1"
                        variant="outline"
                        disabled={busyId === v.id}
                        onClick={() => checkOut(v)}
                        aria-label={`Check out ${nameOf(v)}`}
                      >
                        {busyId === v.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <LogOut className="mr-1 h-4 w-4" />}
                        Check out
                      </Button>
                      <Button variant="ghost" className="h-11 w-11 p-0" asChild>
                        <Link to={`/visits/${v.id}/badge`} aria-label={`Reprint badge for ${nameOf(v)}`} title="Reprint badge">
                          <Printer className="h-4 w-4" />
                        </Link>
                      </Button>
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Visitor</TableHead>
                  <TableHead>Host</TableHead>
                  <TableHead className="hidden lg:table-cell">Purpose</TableHead>
                  <TableHead>Checked in</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <InitialsTile name={nameOf(v)} />
                        <div>
                      <div className="font-medium">{nameOf(v)}</div>
                      <div className="text-sm text-muted-foreground">
                        {v.visitorId?.company || "-"}
                        {v.type === "walk_in" && (
                          <Badge variant="outline" className="ml-2">
                            Walk-in
                          </Badge>
                        )}
                      </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{v.hostId?.name ?? "-"}</TableCell>
                    <TableCell className="hidden max-w-[16rem] truncate lg:table-cell">{v.purpose}</TableCell>
                    <TableCell>
                      {v.checkInAt ? (
                        <>
                          <div>{formatDateTime(v.checkInAt, timezone)}</div>
                          <div className="text-sm text-muted-foreground">{duration(v.checkInAt, dataUpdatedAt || Date.now())} ago</div>
                        </>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="sm" asChild>
                          <Link to={`/visits/${v.id}/badge`} aria-label={`Reprint badge for ${nameOf(v)}`} title="Reprint badge">
                            <Printer className="h-4 w-4" />
                          </Link>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={busyId === v.id}
                          onClick={() => checkOut(v)}
                          aria-label={`Check out ${nameOf(v)}`}
                        >
                          {busyId === v.id ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <LogOut className="mr-1 h-4 w-4" />}
                          Check out
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default OnSite;
