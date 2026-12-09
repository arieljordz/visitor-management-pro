// pages/VisitBadge.tsx
// The printable visitor badge, sized for the site's label (Settings → Site).
// Opened with ?print=1 right after a check-in: it prints by itself, then returns
// to the front desk, so an expected visitor is scan → confirm → badge.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import Spinner from "@/components/ui/LoadingSpinner";
import visitsService from "@/services/visits.service";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import type { BadgeData, BadgeLabelSize } from "@/types/visit.types";

/** Physical label sizes. 62 mm is a continuous roll; 90 mm is cut per badge. */
const LABEL: Record<BadgeLabelSize, { width: string; height: string; layout: "row" | "column" }> = {
  "4x3": { width: "4in", height: "3in", layout: "row" },
  "62mm": { width: "62mm", height: "90mm", layout: "column" },
};

const Badge: React.FC<{ data: BadgeData; onQrLoad: () => void }> = ({ data, onQrLoad }) => {
  const size = LABEL[data.labelSize] ?? LABEL["4x3"];
  const row = size.layout === "row";
  return (
    <div
      className="badge-label flex flex-col overflow-hidden bg-white text-black"
      style={{ width: size.width, height: size.height, boxSizing: "border-box", fontFamily: "Arial, Helvetica, sans-serif" }}
    >
      <div
        className="flex items-center justify-between bg-black text-white"
        style={{ padding: "0.06in 0.12in", fontSize: "9pt", letterSpacing: "0.08em" }}
      >
        <span className="truncate font-semibold">{data.siteName}</span>
        <span className="font-bold">VISITOR</span>
      </div>
      <div
        className={`flex flex-1 ${row ? "flex-row items-center" : "flex-col items-center text-center"}`}
        style={{ padding: "0.12in", gap: "0.1in" }}
      >
        <div className="min-w-0 flex-1" style={{ width: row ? undefined : "100%" }}>
          <div className="font-bold leading-tight" style={{ fontSize: row ? "20pt" : "16pt", wordBreak: "break-word" }}>
            {data.visitorName}
          </div>
          {data.company && (
            <div className="truncate" style={{ fontSize: "11pt", marginTop: "0.04in" }}>
              {data.company}
            </div>
          )}
          <div style={{ fontSize: "9pt", marginTop: "0.12in" }}>
            Host: <strong>{data.hostName ?? "-"}</strong>
          </div>
          <div style={{ fontSize: "9pt" }}>{formatDateTime(data.date, data.timezone)}</div>
        </div>
        <img
          src={data.qr}
          alt="Visit QR code"
          onLoad={onQrLoad}
          style={{ width: row ? "1.3in" : "40mm", height: row ? "1.3in" : "40mm", imageRendering: "pixelated" }}
        />
      </div>
    </div>
  );
};

/**
 * Shrinks the on-screen preview to fit a narrow screen. Print is untouched:
 * the transform and the reserved box only apply on screen, so the printer
 * still gets the label at its physical size.
 */
const FitToWidth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ scale: number; w: number; h: number } | null>(null);

  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const w = inner.current.offsetWidth; // layout size, not affected by the transform
      const h = inner.current.offsetHeight;
      if (!w) return;
      setFit({ scale: Math.min(1, outer.current.clientWidth / w), w, h });
    };
    measure();
    if (typeof ResizeObserver === "undefined" || !outer.current) return;
    const ro = new ResizeObserver(measure);
    ro.observe(outer.current);
    return () => ro.disconnect();
  }, []);

  const scaled = fit && fit.scale < 1;
  return (
    <div ref={outer} className="flex w-full justify-center print:block">
      <div
        data-testid="badge-preview"
        className={scaled ? "h-[var(--fit-h)] w-[var(--fit-w)] print:h-auto print:w-auto" : undefined}
        style={
          scaled
            ? ({ "--fit-w": `${fit.w * fit.scale}px`, "--fit-h": `${fit.h * fit.scale}px`, "--fit-scale": fit.scale } as React.CSSProperties)
            : undefined
        }
      >
        <div
          ref={inner}
          className={`w-max shadow-lg print:shadow-none ${
            scaled ? "origin-top-left [transform:scale(var(--fit-scale))] print:[transform:none]" : ""
          }`}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

const VisitBadge: React.FC = () => {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const autoPrint = params.get("print") === "1";
  const [qrReady, setQrReady] = useState(false);
  const printed = useRef(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["badge", id],
    queryFn: () => visitsService.badge(id),
    enabled: !!id,
  });

  // Print once the QR image has loaded; afterwards go back to the front desk.
  useEffect(() => {
    if (!autoPrint || !data || !qrReady || printed.current) return;
    printed.current = true;
    const back = () => navigate("/front-desk", { replace: true });
    window.addEventListener("afterprint", back, { once: true });
    // Let the browser paint the badge before the print dialog takes over.
    const t = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("afterprint", back);
    };
  }, [autoPrint, data, qrReady, navigate]);

  if (isLoading) return <Spinner fullscreen message="Preparing badge..." />;

  const size = data ? (LABEL[data.labelSize] ?? LABEL["4x3"]) : LABEL["4x3"];

  return (
    <div className="flex min-h-dvh flex-col items-center gap-4 bg-muted p-4 pt-[max(1rem,env(safe-area-inset-top))] md:gap-6 md:p-6 print:block print:min-h-0 print:bg-white print:p-0">
      {/* The printer gets the label size; everything but the badge is hidden. */}
      <style>{`@page { size: ${size.width} ${size.height}; margin: 0; }
@media print { html, body { margin: 0; background: #fff; } .badge-label { break-inside: avoid; } }`}</style>

      <div className="flex w-full max-w-xl flex-wrap items-center justify-between gap-2 print:hidden">
        <Button variant="outline" asChild className="flex-1 sm:flex-none">
          <Link to="/front-desk">
            <ArrowLeft className="mr-1 h-4 w-4" /> Front desk
          </Link>
        </Button>
        {data && (
          <Button className="flex-1 sm:flex-none" onClick={() => window.print()} autoFocus={!autoPrint}>
            <Printer className="mr-1 h-4 w-4" /> Print badge
          </Button>
        )}
      </div>

      {error ? (
        <p role="alert" className="text-destructive print:hidden">
          {errorMessage(error, "This badge can't be printed.")}
        </p>
      ) : (
        data && (
          <>
            <FitToWidth>
              <Badge data={data} onQrLoad={() => setQrReady(true)} />
            </FitToWidth>
            <p className="text-center text-sm text-muted-foreground print:hidden">
              Label: {data.labelSize === "62mm" ? "62 mm roll" : "4 × 3 in"} (change it in Settings → Site)
            </p>
          </>
        )
      )}
    </div>
  );
};

export default VisitBadge;
