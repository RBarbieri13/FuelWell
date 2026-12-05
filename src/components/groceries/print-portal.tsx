"use client";

import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const PRINT_CSS = `@media print {
  body > *:not([data-print-root]) { display: none !important; }
  html, body { background: #fff !important; }
  [data-print-root] { display: block !important; }
}`;

const subscribe = () => () => {};

/**
 * What a printout of this page shows (item 9): only this content, without the
 * app shell, tab bar or sample banner. Hidden on screen.
 */
export function PrintPortal({ children }: { children: React.ReactNode }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  if (!mounted) return null;
  return createPortal(
    <div data-print-root className="hidden bg-white p-6 text-black">
      <style>{PRINT_CSS}</style>
      {children}
    </div>,
    document.body,
  );
}
