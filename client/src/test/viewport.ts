/**
 * jsdom has no matchMedia. This installs one that answers `(min-width: Npx)` /
 * `(max-width: Npx)` queries for a pretend viewport width, so components that
 * use useIsMobile/useMediaQuery can be tested at phone, tablet and desktop sizes.
 */
export function setViewportWidth(width: number) {
  const matches = (query: string) =>
    query.split(/\s+and\s+/).every((part) => {
      const min = /min-width:\s*(\d+)px/.exec(part);
      const max = /max-width:\s*(\d+)px/.exec(part);
      if (min) return width >= Number(min[1]);
      if (max) return width <= Number(max[1]);
      return false;
    });

  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: matches(query),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

/** Removes the fake matchMedia (back to jsdom's default of none). */
export function resetViewport() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  delete (window as any).matchMedia;
}
