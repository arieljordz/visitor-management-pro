// pages/Reports.tsx
// Visit history: filter by site-local dates, host, status and a search, page through
// the result and export exactly that result as CSV. Filters stay in page state, not
// the address bar, so a searched name never lands in browser history.
import React, { useCallback, useMemo, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, ArrowUpDown, Download, Loader2, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import PaginationControls from "@/components/common/PaginationControls";
import AsyncCombobox, { type ComboOption } from "@/components/common/AsyncCombobox";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/useMobile";
import visitsService, { type VisitFilters, type VisitSortColumn } from "@/services/visits.service";
import usersService from "@/services/users.service";
import { useSite } from "@/hooks/useSite";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { errorMessage, saveBlob } from "@/lib/api";
import { addDays, formatDateInZone, localDateKey, zoneLabel } from "@/lib/datetime";
import { VISIT_STATUSES, VISIT_STATUS_LABELS, type Visit, type VisitStatus } from "@/types/visit.types";

const DEFAULT_DAYS = 7;
const ALL = "all";

const nameOf = (v: Visit) =>
  v.visitorId?.fullname || `${v.visitorId?.firstname ?? ""} ${v.visitorId?.lastname ?? ""}`.trim() || "—";

const timeOnly = (iso: string | null | undefined, timeZone: string) =>
  iso ? new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso)) : "—";

/** "1h 30m" between check-in and check-out. */
const duration = (v: Visit) => {
  if (!v.checkInAt || !v.checkOutAt) return "—";
  const mins = Math.max(0, Math.round((new Date(v.checkOutAt).getTime() - new Date(v.checkInAt).getTime()) / 60_000));
  const h = Math.floor(mins / 60);
  return h ? `${h}h ${String(mins % 60).padStart(2, "0")}m` : `${mins}m`;
};

const STATUS_VARIANT: Record<VisitStatus, "default" | "secondary" | "destructive" | "outline"> = {
  expected: "outline",
  checked_in: "default",
  checked_out: "secondary",
  no_show: "destructive",
  cancelled: "outline",
};

const SortHeader: React.FC<{
  column: VisitSortColumn;
  label: string;
  sort: { column: VisitSortColumn; order: "asc" | "desc" };
  onSort: (column: VisitSortColumn) => void;
  className?: string;
}> = ({ column, label, sort, onSort, className }) => {
  const active = sort.column === column;
  const Icon = !active ? ArrowUpDown : sort.order === "asc" ? ArrowUp : ArrowDown;
  return (
    <TableHead className={className} aria-sort={active ? (sort.order === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" className="inline-flex items-center gap-1 hover:text-foreground" onClick={() => onSort(column)}>
        {label}
        <Icon className={`h-3.5 w-3.5 ${active ? "" : "opacity-40"}`} aria-hidden />
      </button>
    </TableHead>
  );
};

const Reports: React.FC = () => {
  const { timezone } = useSite();
  const today = localDateKey(new Date(), timezone);
  const defaults = useMemo(() => ({ from: addDays(today, -(DEFAULT_DAYS - 1)), to: today }), [today]);

  // null = not touched yet: follow the site's "today" once the site (and its zone) loads.
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [host, setHost] = useState<ComboOption | null>(null);
  const [status, setStatus] = useState<VisitStatus | typeof ALL>(ALL);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ column: VisitSortColumn; order: "asc" | "desc" }>({ column: "date", order: "desc" });
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [exporting, setExporting] = useState(false);
  const isMobile = useIsMobile();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const q = useDebouncedValue(search.trim(), 400);
  const fromValue = from ?? defaults.from;
  const toValue = to ?? defaults.to;
  const rangeError = fromValue && toValue && fromValue > toValue ? "The start date is after the end date." : null;

  const filters: VisitFilters = {
    from: fromValue || undefined,
    to: toValue || undefined,
    hostId: host?.value,
    status: status === ALL ? undefined : status,
    q: q || undefined,
    sortColumn: sort.column,
    sortOrder: sort.order,
  };

  const { data, isLoading, isError, isFetching } = useQuery({
    queryKey: ["visits", "history", filters, page, limit],
    queryFn: () => visitsService.list({ ...filters, page, limit }),
    enabled: !rangeError,
    placeholderData: keepPreviousData,
  });
  const rows = data?.items ?? [];
  // Filters tucked into the phone sheet that differ from the defaults.
  const activeFilters =
    (fromValue !== defaults.from || toValue !== defaults.to ? 1 : 0) + (host ? 1 : 0) + (status !== ALL ? 1 : 0);
  const total = data?.meta.total ?? 0;

  // Any filter change starts again from page 1.
  const update =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setPage(1);
    };

  const onSort = useCallback((column: VisitSortColumn) => {
    setSort((prev) => ({ column, order: prev.column === column && prev.order === "desc" ? "asc" : "desc" }));
    setPage(1);
  }, []);

  const reset = () => {
    setFrom(null);
    setTo(null);
    setHost(null);
    setStatus(ALL);
    setSearch("");
    setPage(1);
  };

  const fetchHosts = useCallback(async (term: string): Promise<ComboOption[]> => {
    const { items } = await usersService.getHosts({ search: term, limit: 10, sortColumn: "name", sortOrder: "asc" });
    return items.map((u) => ({ value: u.id, label: u.name, description: u.email }));
  }, []);

  const exportCsv = async () => {
    setExporting(true);
    try {
      // The search box may be ahead of the debounced query: export what was typed.
      const file = await visitsService.exportCsv({ ...filters, q: search.trim() || undefined });
      saveBlob(file.blob, file.filename);
      const count = file.headers.get("X-Row-Count");
      if (file.headers.get("X-Truncated")) {
        toast.warning(`Exported the first ${count} visits. Narrow the dates to export the rest.`);
      } else {
        toast.success(count ? `Exported ${count} visit${count === "1" ? "" : "s"}.` : "Export downloaded.");
      }
    } catch (err) {
      toast.error(errorMessage(err, "Export failed."));
    } finally {
      setExporting(false);
    }
  };

  /** From / To / Host / Status: inline from md up, in a bottom sheet on phones. */
  const filterFields = (
    <>
          <div className="space-y-1.5 md:w-40">
            <Label htmlFor="report-from">From</Label>
            <Input id="report-from" type="date" value={fromValue} max={toValue || undefined} onChange={(e) => update(setFrom)(e.target.value)} />
          </div>
          <div className="space-y-1.5 md:w-40">
            <Label htmlFor="report-to">To</Label>
            <Input id="report-to" type="date" value={toValue} min={fromValue || undefined} onChange={(e) => update(setTo)(e.target.value)} />
          </div>
          <div className="space-y-1.5 md:w-56">
            <Label htmlFor="report-host">Host</Label>
            <div className="flex gap-1">
              <div className="min-w-0 flex-1">
                <AsyncCombobox
                  id="report-host"
                  queryKey="host-options"
                  fetchOptions={fetchHosts}
                  value={host?.value ?? ""}
                  selected={host}
                  onChange={update(setHost)}
                  placeholder="All hosts"
                  searchPlaceholder="Search hosts..."
                  emptyText="No hosts found."
                />
              </div>
              {host && (
                <Button variant="ghost" size="icon" aria-label="Clear host" onClick={() => update(setHost)(null)}>
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
          <div className="space-y-1.5 md:w-40">
            <Label htmlFor="report-status">Status</Label>
            <Select value={status} onValueChange={(v) => update(setStatus)(v as VisitStatus | typeof ALL)}>
              <SelectTrigger id="report-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>All statuses</SelectItem>
                {VISIT_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {VISIT_STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
    </>
  );

  return (
    <div className="space-y-4 p-4 md:space-y-6 md:p-6">
      <PageHeader
        title="Reports"
        description={`Visit history. Dates and times are in the site's time zone (${zoneLabel(timezone)}).`}
      />

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4 md:items-start md:gap-4 md:p-5">
          {!isMobile && filterFields}
          <div className="min-w-0 flex-1 space-y-1.5 md:min-w-[12rem]">
            <Label htmlFor="report-search">Search</Label>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id="report-search"
                value={search}
                onChange={(e) => update(setSearch)(e.target.value)}
                placeholder="Visitor, company, host, purpose…"
                className="pl-8"
                maxLength={100}
              />
            </div>
          </div>
          {isMobile && (
            <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" className="h-11 shrink-0" aria-label={`Filters${activeFilters ? ` (${activeFilters} active)` : ""}`}>
                  <SlidersHorizontal className="h-4 w-4" />
                  Filters
                  {activeFilters > 0 && <Badge className="ml-1 px-1.5">{activeFilters}</Badge>}
                </Button>
              </SheetTrigger>
              <SheetContent
                side="bottom"
                className="max-h-[calc(100dvh-env(safe-area-inset-top))] overflow-y-auto rounded-t-xl pb-[max(1.5rem,env(safe-area-inset-bottom))]"
              >
                <SheetHeader className="text-left">
                  <SheetTitle>Filters</SheetTitle>
                  <SheetDescription>Narrow the visit history.</SheetDescription>
                </SheetHeader>
                <div className="mt-4 grid gap-4">{filterFields}</div>
                {rangeError && <p className="mt-3 text-sm text-destructive">{rangeError}</p>}
                <SheetFooter className="mt-6 gap-2">
                  <Button variant="outline" onClick={reset}>
                    <RotateCcw className="mr-1 h-4 w-4" /> Reset
                  </Button>
                  <Button onClick={() => setFiltersOpen(false)}>Show {total} visit{total === 1 ? "" : "s"}</Button>
                </SheetFooter>
              </SheetContent>
            </Sheet>
          )}
          {rangeError && <p className="w-full text-sm text-destructive">{rangeError}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 p-4 md:p-6">
          <CardTitle className="text-lg">
            Visits {data && !rangeError && <span className="text-muted-foreground">({total})</span>}
            {isFetching && !isLoading && (
              <Loader2 className="ml-2 inline h-4 w-4 animate-spin text-muted-foreground" aria-label="Refreshing" />
            )}
          </CardTitle>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <Button variant="ghost" className="max-md:hidden" onClick={reset}>
              <RotateCcw className="mr-1 h-4 w-4" /> Reset filters
            </Button>
            <Button className="flex-1 sm:flex-none" onClick={exportCsv} disabled={exporting || !!rangeError || total === 0}>
              {exporting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Download className="mr-1 h-4 w-4" />}
              Export CSV
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          {rangeError ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Fix the dates to see visits.</p>
          ) : isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : isError ? (
            <p className="text-sm text-destructive">Couldn't load visits.</p>
          ) : rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No visits match these filters.</p>
          ) : (
            <>
              <div className="overflow-x-auto max-sm:[&_td]:px-2 max-sm:[&_th]:px-2">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <SortHeader column="date" label="Date" sort={sort} onSort={onSort} />
                      <SortHeader column="visitor" label="Visitor" sort={sort} onSort={onSort} />
                      <SortHeader column="host" label="Host" sort={sort} onSort={onSort} className="hidden md:table-cell" />
                      <TableHead className="hidden xl:table-cell">Purpose</TableHead>
                      <SortHeader column="status" label="Status" sort={sort} onSort={onSort} />
                      <SortHeader column="checkInAt" label="In" sort={sort} onSort={onSort} className="hidden xl:table-cell" />
                      <SortHeader column="checkOutAt" label="Out" sort={sort} onSort={onSort} className="hidden xl:table-cell" />
                      <TableHead className="hidden text-right sm:table-cell">Duration</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((v) => (
                      <TableRow key={v.id}>
                        <TableCell className="whitespace-nowrap">
                          {formatDateInZone(v.checkInAt ?? v.expectedAt ?? v.createdAt, timezone)}
                          {/* In/Out columns are hidden below xl: show the times here instead. */}
                          {v.checkInAt && (
                            <div className="whitespace-normal text-xs tabular-nums text-muted-foreground xl:hidden">
                              {timeOnly(v.checkInAt, timezone)}–{timeOnly(v.checkOutAt, timezone)}
                              {v.checkOutAt && <span className="sm:hidden"> · {duration(v)}</span>}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="font-medium">{nameOf(v)}</div>
                          <div className="text-sm text-muted-foreground">
                            {v.visitorId?.company || "-"}
                            {v.type === "walk_in" && " · Walk-in"}
                          </div>
                          {v.hostId?.name && <div className="text-xs text-muted-foreground md:hidden">Host: {v.hostId.name}</div>}
                        </TableCell>
                        <TableCell className="hidden md:table-cell">{v.hostId?.name ?? "—"}</TableCell>
                        <TableCell className="hidden max-w-[14rem] truncate xl:table-cell">{v.purpose}</TableCell>
                        <TableCell>
                          <Badge variant={STATUS_VARIANT[v.status]} className="whitespace-nowrap">{VISIT_STATUS_LABELS[v.status]}</Badge>
                        </TableCell>
                        <TableCell className="hidden whitespace-nowrap tabular-nums xl:table-cell">{timeOnly(v.checkInAt, timezone)}</TableCell>
                        <TableCell className="hidden whitespace-nowrap tabular-nums xl:table-cell">
                          {timeOnly(v.checkOutAt, timezone)}
                          {v.autoCheckedOut && (
                            <span className="ml-1 text-xs text-muted-foreground" title="Checked out automatically at midnight">
                              (auto)
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="hidden text-right tabular-nums sm:table-cell">{duration(v)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <div className="mt-4">
                <PaginationControls
                  currentPage={page}
                  totalPages={data?.meta.totalPages ?? 1}
                  totalRecords={total}
                  itemsPerPage={limit}
                  onPageChange={setPage}
                  onItemsPerPageChange={(size) => {
                    setLimit(size);
                    setPage(1);
                  }}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Reports;
