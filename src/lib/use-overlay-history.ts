"use client";

import { useEffect, useRef, type RefObject } from "react";

function remember(pushed: RefObject<boolean>, storageKey: string, value: boolean) {
  pushed.current = value;
  try {
    if (value) window.sessionStorage.setItem(storageKey, "1");
    else window.sessionStorage.removeItem(storageKey);
  } catch {
    // Without storage a reload falls back to closing in place.
  }
}

/**
 * One history entry for an overlay a page opens over itself (a recipe, the cook view), so the phone Back
 * gesture closes the overlay and stays on the page, and the close button steps back instead of leaving a
 * dead entry. `sync` shows whatever the URL names and says whether anything is open. The pushed flag is
 * mirrored in sessionStorage because a reload keeps the entry but not the ref.
 * `keepOnUnmount` is for an overlay whose URL marker only this hook ever writes (the cook view): its host can
 * remount mid-load (sheet to desktop pane), and clearing the flag then would strand the pushed entry.
 */
export function useOverlayHistory(
  storageKey: string,
  sync: (params: URLSearchParams) => boolean,
  { keepOnUnmount = false }: { keepOnUnmount?: boolean } = {},
) {
  const pushed = useRef(false);
  const syncRef = useRef(sync);
  useEffect(() => {
    syncRef.current = sync;
  });

  useEffect(() => {
    const read = () => syncRef.current(new URLSearchParams(window.location.search));
    let stored = false;
    try {
      stored = window.sessionStorage.getItem(storageKey) === "1";
    } catch {
      stored = false;
    }
    // The ref survives the dev double mount, whose cleanup below clears storage.
    remember(pushed, storageKey, read() && (pushed.current || stored));

    const onPopState = () => remember(pushed, storageKey, read());
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (keepOnUnmount) return;
      // Leaving the page: a later link straight to the overlay must close in place.
      try {
        window.sessionStorage.removeItem(storageKey);
      } catch {
        // Nothing stored.
      }
    };
  }, [storageKey, keepOnUnmount]);

  return {
    /** Call after showing the overlay. Moving between overlays reuses the one entry, so a single Back returns to the page. */
    open(url: string) {
      if (pushed.current) {
        window.history.replaceState(null, "", url);
      } else {
        window.history.pushState(null, "", url);
        remember(pushed, storageKey, true);
      }
    },
    /** `closedUrl` is used only when there is no pushed entry to step back over. */
    close(closedUrl: string) {
      if (pushed.current) {
        window.history.back();
        return;
      }
      window.history.replaceState(null, "", closedUrl);
      syncRef.current(new URLSearchParams(window.location.search));
    },
  };
}
