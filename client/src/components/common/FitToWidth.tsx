import React, { useLayoutEffect, useRef, useState } from "react";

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

export default FitToWidth;
