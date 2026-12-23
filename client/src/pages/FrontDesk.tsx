// pages/FrontDesk.tsx
// One search box for everything: a USB/Bluetooth scanner types the QR token and presses
// Enter; reception can also type a name, email or company, or use the webcam.
// Expected visitor: scan → confirm (Enter) → the badge page prints. Walk-ins from here too.
import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Camera, Loader2, LogIn, LogOut, ScanLine, Search, UserPlus, X } from "lucide-react";
import InitialsTile from "@/components/common/InitialsTile";
import PageHeader from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import CameraScanDialog from "@/components/frontDesk/CameraScanDialog";
import WalkInDialog from "@/components/frontDesk/WalkInDialog";
import visitsService from "@/services/visits.service";
import { useSite } from "@/hooks/useSite";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import { VISIT_STATUS_VARIANT } from "@/lib/status";
import { cn } from "@/lib/utils";
import { VISIT_STATUS_LABELS, type LookupResult, type Visit, type WalkInPayload } from "@/types/visit.types";
import type { Visitor } from "@/types/visitor.types";

const nameOf = (v?: Pick<Visitor, "fullname" | "firstname" | "lastname"> | null) =>
  v ? v.fullname || `${v.firstname} ${v.lastname}` : "Unknown visitor";

const frontDeskKeys = {
  expected: ["visits", "expected-today"] as const,
  onSite: ["visits", "on-site"] as const,
};

/** One visit: who, whom they're seeing, when, and the next action. */
const VisitRow: React.FC<{
  visit: Visit;
  timezone: string;
  busy: boolean;
  onCheckIn: (v: Visit) => void;
  onCheckOut: (v: Visit) => void;
  highlight?: boolean;
  /** Put the action under the cursor, so Enter confirms (after a scan only). */
  focusAction?: boolean;
}> = ({ visit, timezone, busy, onCheckIn, onCheckOut, highlight, focusAction }) => {
  const when = visit.status === "checked_in" ? visit.checkInAt : visit.expectedAt;
  return (
    <li
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5",
        highlight && "rounded-lg bg-primary/5 px-4 shadow-highlight",
      )}
    >
      <InitialsTile name={nameOf(visit.visitorId)} />
      <div className="min-w-0 flex-1 md:basis-40">
        <p className="truncate font-semibold">{nameOf(visit.visitorId)}</p>
        {visit.visitorId?.company && <p className="truncate text-sm text-muted-foreground">{visit.visitorId.company}</p>}
      </div>
      <Badge variant={VISIT_STATUS_VARIANT[visit.status]} className="shrink-0 md:order-1">
        {VISIT_STATUS_LABELS[visit.status]}
      </Badge>
      <div className="min-w-0 text-sm max-md:w-full md:flex-1 md:basis-56">
        <p className="md:truncate">
          {visit.purpose} <span className="text-muted-foreground">with</span> {visit.hostId?.name ?? "-"}
        </p>
        {when && (
          <p className="tabular-nums text-muted-foreground">
            {visit.status === "checked_in" ? "in since" : "expected"} {formatDateTime(when, timezone)}
          </p>
        )}
      </div>
      {visit.status === "expected" && (
        <Button className="max-md:w-full md:order-2 md:w-56" disabled={busy} onClick={() => onCheckIn(visit)} autoFocus={focusAction}>
          {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <LogIn className="mr-1 h-4 w-4" />}
          Check in & print badge
        </Button>
      )}
      {visit.status === "checked_in" && (
        <Button
          className="max-md:w-full md:order-2 md:w-56"
          variant="outline"
          disabled={busy}
          onClick={() => onCheckOut(visit)}
          autoFocus={focusAction}
        >
          {busy ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <LogOut className="mr-1 h-4 w-4" />}
          Check out
        </Button>
      )}
    </li>
  );
};

const FrontDesk: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { timezone } = useSite();
  const inputRef = useRef<HTMLInputElement>(null);

  const [text, setText] = useState("");
  const [result, setResult] = useState<LookupResult | null>(null);
  const [searchedFor, setSearchedFor] = useState("");
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [walkIn, setWalkIn] = useState<{ visitor: Visitor | null; text: string } | null>(null);
  // Only the latest search may update the results (typing and a scanner's Enter can overlap).
  const seq = useRef(0);

  const expected = useQuery({
    queryKey: frontDeskKeys.expected,
    queryFn: visitsService.expectedToday,
    refetchInterval: 60_000,
  });

  const focusSearch = () => requestAnimationFrame(() => inputRef.current?.focus());

  const reset = useCallback(() => {
    seq.current++;
    setText("");
    setResult(null);
    setSearchedFor("");
    setSearching(false);
    focusSearch();
  }, []);

  const search = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    const mine = ++seq.current;
    setSearching(true);
    try {
      const data = await visitsService.lookup(q);
      if (mine !== seq.current) return;
      setResult(data);
      setSearchedFor(q);
    } catch (err) {
      if (mine === seq.current) toast.error(errorMessage(err, "Search failed."));
    } finally {
      if (mine === seq.current) setSearching(false);
    }
  }, []);

  // Live search while typing a name; a scanner's Enter searches immediately.
  const debounced = useDebouncedValue(text, 350);
  useEffect(() => {
    const q = debounced.trim();
    if (q.length >= 2 && q !== searchedFor) void search(q);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a new debounced value should search
  }, [debounced, search]);

  const refreshLists = () => {
    queryClient.invalidateQueries({ queryKey: ["visits"] });
  };

  const checkIn = async (visit: Visit) => {
    setBusyId(visit.id);
    try {
      await visitsService.checkIn(visit.id);
      toast.success(`${nameOf(visit.visitorId)} checked in. ${visit.hostId?.name ?? "The host"} has been emailed.`);
      refreshLists();
      navigate(`/visits/${visit.id}/badge?print=1`);
    } catch (err) {
      toast.error(errorMessage(err, "Check-in failed."));
      refreshLists();
      if (searchedFor) void search(searchedFor);
    } finally {
      setBusyId(null);
    }
  };

  const checkOut = async (visit: Visit) => {
    setBusyId(visit.id);
    try {
      await visitsService.checkOut(visit.id);
      toast.success(`${nameOf(visit.visitorId)} checked out.`);
      refreshLists();
      reset();
    } catch (err) {
      toast.error(errorMessage(err, "Check-out failed."));
    } finally {
      setBusyId(null);
    }
  };

  const submitWalkIn = async (payload: WalkInPayload) => {
    try {
      const visit = await visitsService.walkIn(payload);
      toast.success(`${nameOf(visit.visitorId)} checked in. ${visit.hostId?.name ?? "The host"} has been emailed.`);
      setWalkIn(null);
      refreshLists();
      navigate(`/visits/${visit.id}/badge?print=1`);
    } catch (err) {
      toast.error(errorMessage(err, "Walk-in failed."));
    }
  };

  const tokenVisit = result?.match === "token" ? result.visits[0] : null;
  const nothingFound = result && result.visits.length === 0 && result.visitors.length === 0;

  return (
    <div className="space-y-4 p-4 md:space-y-6 md:p-6">
      <PageHeader title="Front Desk" description="Scan a visitor's QR code, or search by name, email or company." />

      <div className="space-y-4">
          <form
            className="flex flex-wrap gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void search(text);
            }}
          >
            <div className="relative w-full rounded-lg bg-card shadow-highlight lg:w-auto lg:min-w-[20rem] lg:flex-1">
              <ScanLine className="pointer-events-none absolute left-3.5 top-1/2 h-6 w-6 -translate-y-1/2 text-primary md:left-4" aria-hidden />
              <Input
                ref={inputRef}
                autoFocus
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  if (!e.target.value) reset();
                }}
                onKeyDown={(e) => e.key === "Escape" && reset()}
                placeholder="Scan a QR code or type a name…"
                aria-label="Scan or search"
                autoComplete="off"
                spellCheck={false}
                className="h-14 rounded-lg border-0 bg-transparent pl-12 pr-12 text-base max-md:h-14 md:h-16 md:pl-14 md:text-xl"
              />
              {text && (
                <button
                  type="button"
                  onClick={reset}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-muted-foreground hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <Button type="submit" size="lg" className="flex-1 max-sm:px-3 lg:h-16 lg:flex-none" disabled={!text.trim() || searching}>
              {searching ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Search className="mr-1 h-4 w-4" />}
              Search
            </Button>
            <Button type="button" size="lg" variant="secondary" className="flex-1 max-sm:px-3 lg:h-16 lg:flex-none" onClick={() => setCameraOpen(true)}>
              <Camera className="mr-1 h-4 w-4" /> Camera
            </Button>
            <Button type="button" size="lg" variant="secondary" className="flex-1 max-sm:px-3 lg:h-16 lg:flex-none" onClick={() => setWalkIn({ visitor: null, text: "" })}>
              <UserPlus className="mr-1 h-4 w-4" /> Walk-in
            </Button>
          </form>

          <div aria-live="polite" className="space-y-4 empty:hidden">
            {tokenVisit && (
              <>
                {tokenVisit.status === "expected" || tokenVisit.status === "checked_in" ? (
                  <ul>
                    <VisitRow
                      visit={tokenVisit}
                      timezone={timezone}
                      busy={busyId === tokenVisit.id}
                      onCheckIn={checkIn}
                      onCheckOut={checkOut}
                      highlight
                      focusAction
                    />
                  </ul>
                ) : (
                  <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm">
                    This code belongs to {nameOf(tokenVisit.visitorId)}'s visit, which is{" "}
                    <strong>{VISIT_STATUS_LABELS[tokenVisit.status].toLowerCase()}</strong>. It can't be used to check in.
                  </p>
                )}
              </>
            )}

            {result?.match === "search" && result.visits.length > 0 && (
              <section>
                <h2 className="mb-2 text-lg font-semibold">Today's visits</h2>
                <ul className={result.visits.length > 1 ? "divide-y rounded-lg border bg-card px-4" : undefined}>
                  {result.visits.map((v, i) => (
                    <VisitRow
                      key={v.id}
                      visit={v}
                      timezone={timezone}
                      busy={busyId === v.id}
                      onCheckIn={checkIn}
                      onCheckOut={checkOut}
                      highlight={result.visits.length === 1 && i === 0}
                    />
                  ))}
                </ul>
              </section>
            )}

            {result?.match === "search" && result.visitors.length > 0 && (
              <section>
                <h2 className="mb-2 text-lg font-semibold">Known visitors without a visit today</h2>
                <ul className="divide-y rounded-lg border bg-card px-4">
                  {result.visitors.map((v) => (
                    <li key={v.id} className="flex items-center gap-3 py-3">
                      <InitialsTile name={nameOf(v)} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{nameOf(v)}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {[v.company, v.email].filter(Boolean).join(" · ") || "No other details"}
                        </p>
                      </div>
                      <Button size="sm" variant="secondary" onClick={() => setWalkIn({ visitor: v, text: "" })}>
                        <UserPlus className="mr-1 h-4 w-4" /> Walk-in
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {nothingFound && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed bg-card p-4">
                <p className="text-sm text-muted-foreground">
                  No one matches "<span className="font-medium text-foreground">{searchedFor}</span>".
                </p>
                <Button variant="secondary" onClick={() => setWalkIn({ visitor: null, text: searchedFor })}>
                  <UserPlus className="mr-1 h-4 w-4" /> Record a walk-in
                </Button>
              </div>
            )}
          </div>
      </div>

      <Card>
        <CardHeader className="p-4 pb-3 md:p-6 md:pb-3">
          <CardTitle className="text-lg">
            Expected today {expected.data && <span className="text-muted-foreground">({expected.data.length})</span>}
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4 pt-0 md:p-6 md:pt-0">
          {expected.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : expected.isError ? (
            <p className="text-sm text-destructive">Couldn't load today's visits.</p>
          ) : expected.data?.length ? (
            <ul className="divide-y border-t">
              {expected.data.map((v) => (
                <VisitRow key={v.id} visit={v} timezone={timezone} busy={busyId === v.id} onCheckIn={checkIn} onCheckOut={checkOut} />
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No one else is expected today.</p>
          )}
        </CardContent>
      </Card>

      <CameraScanDialog
        isOpen={cameraOpen}
        onClose={() => {
          setCameraOpen(false);
          focusSearch();
        }}
        onScan={(token) => {
          setCameraOpen(false);
          setText(token);
          void search(token);
        }}
      />

      <WalkInDialog
        isOpen={!!walkIn}
        visitor={walkIn?.visitor}
        searchText={walkIn?.text}
        onCancel={() => {
          setWalkIn(null);
          focusSearch();
        }}
        onSubmit={submitWalkIn}
      />
    </div>
  );
};

export default FrontDesk;
