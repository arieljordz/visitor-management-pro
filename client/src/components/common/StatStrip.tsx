import React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface StatItem {
  label: string;
  /** undefined while loading. */
  value?: number;
  icon: LucideIcon;
  tone?: "primary" | "success" | "warning" | "destructive";
}

const TONE = {
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  destructive: "text-destructive",
} as const;

/** One slim row of numbers above a list, so the list itself stays near the top. */
const StatStrip: React.FC<{ items: StatItem[] }> = ({ items }) => (
  <dl
    className={cn(
      // gap-px over the border colour draws the dividers, whichever way the cells wrap.
      "grid gap-px overflow-hidden rounded-lg border bg-border",
      items.length === 3 ? "grid-cols-3" : "grid-cols-2 lg:grid-cols-4",
    )}
  >
    {items.map(({ label, value, icon: Icon, tone = "primary" }) => (
      <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-1 bg-card p-3 md:flex-row md:items-center md:justify-start md:gap-3 md:px-5">
        <dt className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground md:order-last md:text-sm">{label}</dt>
        <dd className="flex items-center gap-2 font-display text-xl font-semibold tabular-nums md:text-2xl">
          <Icon className={cn("h-4 w-4 shrink-0 md:h-5 md:w-5", TONE[tone])} aria-hidden />
          {value ?? "–"}
        </dd>
      </div>
    ))}
  </dl>
);

export default StatStrip;
