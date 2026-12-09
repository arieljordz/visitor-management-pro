import * as React from "react";

/** Tailwind's default breakpoints (tailwind.config.ts has no custom `screens`). */
export const BREAKPOINTS = { sm: 640, md: 768, lg: 1024, xl: 1280 } as const;

const MOBILE_BREAKPOINT = BREAKPOINTS.md;

/**
 * Subscribes to a CSS media query. Reads it synchronously on first render so
 * layouts do not flash the desktop version on a phone. Returns false where
 * matchMedia is unavailable (jsdom in tests).
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = React.useCallback(
    (onChange: () => void) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener("change", onChange);
      return () => mql.removeEventListener("change", onChange);
    },
    [query],
  );
  const getSnapshot = () =>
    typeof window !== "undefined" && !!window.matchMedia && window.matchMedia(query).matches;
  return React.useSyncExternalStore(subscribe, getSnapshot, () => false);
}

/** True below the `md` breakpoint (phones). */
export function useIsMobile() {
  return useMediaQuery(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
}

/** True from the `lg` breakpoint up (laptops and desktops). */
export function useIsDesktop() {
  return useMediaQuery(`(min-width: ${BREAKPOINTS.lg}px)`);
}
