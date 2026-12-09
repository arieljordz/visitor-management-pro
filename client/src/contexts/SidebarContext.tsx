import React, { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { useIsDesktop, useIsMobile } from "@/hooks/useMobile";

/**
 * Sidebar state for the three layouts:
 * - phone (< md): an off-canvas drawer, closed by default (`mobileOpen`).
 * - tablet (md–lg): an icon rail by default, expandable.
 * - desktop (≥ lg): expanded by default, collapsible to the rail.
 * The tablet and desktop choices are remembered per browser.
 */
interface SidebarContextType {
  isMobile: boolean;
  /** Phone drawer visibility. */
  mobileOpen: boolean;
  /** Tablet/desktop: labels shown (true) or icon rail (false). */
  expanded: boolean;
  /** Opens/closes the drawer on phones, expands/collapses the rail otherwise. */
  toggle: () => void;
  closeMobile: () => void;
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

  const [mobileOpen, setMobileOpen] = useState(false);
  const [expanded, setExpanded] = useState(() => readPref(tier) ?? tier === "desktop");

  // Crossing md/lg re-applies that tier's remembered choice (or its default).
  useEffect(() => {
    setExpanded(readPref(tier) ?? tier === "desktop");
  }, [tier]);

  // Leaving the phone layout closes the drawer.
  useEffect(() => {
    if (!isMobile) setMobileOpen(false);
  }, [isMobile]);

  const toggle = useCallback(() => {
    if (isMobile) {
      setMobileOpen((o) => !o);
      return;
    }
    setExpanded((e) => {
      writePref(tier, !e);
      return !e;
    });
  }, [isMobile, tier]);

  const closeMobile = useCallback(() => setMobileOpen(false), []);

  return (
    <SidebarContext.Provider value={{ isMobile, mobileOpen, expanded, toggle, closeMobile }}>
      {children}
    </SidebarContext.Provider>
  );
};
