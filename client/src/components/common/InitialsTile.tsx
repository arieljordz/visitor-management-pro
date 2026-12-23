import React from "react";
import { cn, initials } from "@/lib/utils";

/** A person's initials beside their name (decorative), or alone with `labelled`. */
const InitialsTile: React.FC<{ name: string; labelled?: boolean; className?: string }> = ({ name, labelled, className }) => (
  <span
    {...(labelled ? { role: "img", "aria-label": name, title: name } : { "aria-hidden": true })}
    className={cn(
      "flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-sm font-semibold text-primary",
      className,
    )}
  >
    {initials(name)}
  </span>
);

export default InitialsTile;
