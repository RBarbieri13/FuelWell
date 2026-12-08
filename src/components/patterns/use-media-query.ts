"use client";

import { useSyncExternalStore } from "react";

/**
 * Live media query. The server snapshot is `false`, so the first paint is the
 * phone layout and the desktop variant swaps in on hydration.
 */
export function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** Tailwind's `md` breakpoint (48rem), where sheets become popovers. */
export const MD_UP = "(min-width: 48rem)";
