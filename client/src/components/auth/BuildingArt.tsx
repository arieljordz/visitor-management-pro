import React from "react";

// Windows, row by row: "." dark, "o" lit, "O" lit in the live cyan.
const BLOCKS = [
  { x: 162, y: 54, rows: [".o..", "O..o", "o..o", "..O.", "o...", "oo..", "O..o"] },
  { x: 49, y: 238, rows: [".o", "o.", ".."] },
  { x: 361, y: 192, rows: ["..", ".O", ".."] },
];
const FILL: Record<string, string> = { ".": "fill-accent", o: "fill-primary", O: "fill-live" };

/** The logo's building at night, with some windows lit. Decorative. */
const BuildingArt: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 480 440" className={className} aria-hidden>
    <g className="fill-card stroke-primary" strokeWidth="3" strokeLinejoin="round">
      <path d="M32 430V218h102v212z" />
      <path d="M342 430V172h106v258z" />
      <path d="M134 430V32h208v398z" />
    </g>
    {BLOCKS.flatMap(({ x, y, rows }) =>
      rows.flatMap((row, r) =>
        Array.from(row).map((cell, c) => (
          <rect key={`${x}-${r}-${c}`} x={x + c * 42} y={y + r * 46} width="26" height="30" rx="3" className={FILL[cell]} />
        )),
      ),
    )}
    <path d="M206 430v-48h64v48z" className="fill-live [filter:drop-shadow(0_0_18px_hsl(var(--live)))]" />
    <path d="M238 382v48" className="stroke-background" strokeWidth="3" />
    <path d="M0 430h480" className="stroke-live" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export default BuildingArt;
