import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { useIsDesktop, useIsMobile } from "@/hooks/useMobile";

/**
 * Sidebar state for the three layouts:
 * - phone (< md): no sidebar; MobileNav shows a bottom tab bar.
 * - tablet (md–lg): an icon rail by default, expandable.
 * - desktop (≥ lg): expanded by default, collapsible to the rail.
 * The tablet and desktop choices are remembered per browser.
 */
interface SidebarContextType {
  isMobile: boolean;
  /** Tablet/desktop: labels shown (true) or icon rail (false). */
  expanded: boolean;
  toggle: () => void;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export const useSidebar = () => {
  const context = useContext(SidebarContext);
  if (context === undefined) {
    throw new Error("useSidebar must be used within a SidebarProvider");
  }
  return context;
};

const storageKey = (tier: "tablet" | "desktop") => `vms.sidebar.expanded.${tier}`;

function readPref(tier: "tablet" | "desktop"): boolean | null {
  try {
    const v = window.localStorage.getItem(storageKey(tier));
    return v === null ? null : v === "true";
  } catch {
    return null;
  }
}

function writePref(tier: "tablet" | "desktop", value: boolean) {
  try {
    window.localStorage.setItem(storageKey(tier), String(value));
  } catch {
    // Storage blocked (private mode): the choice just lasts for this page load.
  }
}

export const SidebarProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const isMobile = useIsMobile();
  const isDesktop = useIsDesktop();
  const tier = isDesktop ? "desktop" : "tablet";

  const [expanded, setExpanded] = useState(() => readPref(tier) ?? tier === "desktop");

  // Crossing md/lg re-applies that tier's remembered choice (or its default).
  useEffect(() => {
    setExpanded(readPref(tier) ?? tier === "desktop");
  }, [tier]);

  const toggle = useCallback(() => {
    setExpanded((e) => {
      writePref(tier, !e);
      return !e;
    });
  }, [tier]);

  return (
    <SidebarContext.Provider value={{ isMobile, expanded, toggle }}>
      {children}
    </SidebarContext.Provider>
  );
};
