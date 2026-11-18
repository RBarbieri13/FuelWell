"use client";

import { useLayoutEffect, type ReactNode } from "react";
import { synchronizeIdentityScope } from "@/lib/profile-preferences";
import { createClient } from "@/lib/supabase/client";
import { PreviewIdentityProvider } from "./preview-identity";

export function IdentityStoreBoundary({ children, initialUserId, preview, observeAuth }: {
  children: ReactNode;
  initialUserId: string | null;
  preview: boolean;
  observeAuth: boolean;
}) {
  useLayoutEffect(() => {
    synchronizeIdentityScope(initialUserId
      ? { mode: "authenticated", userId: initialUserId }
      : { mode: preview ? "preview" : "anonymous" });
    if (!observeAuth) return;

    // Server-rendered content and unsaved form inputs belong to the original
    // session too. A document navigation clears them and the router cache.
    const { data: { subscription } } = createClient().auth.onAuthStateChange((_event, session) => {
      if ((session?.user.id ?? null) === initialUserId) return;
      synchronizeIdentityScope({ mode: "anonymous" });
      document.documentElement.style.visibility = "hidden";
      if (session) window.location.reload();
      else window.location.replace("/login");
    });
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      subscription.unsubscribe();
      window.removeEventListener("pageshow", restore);
    };
  }, [initialUserId, observeAuth, preview]);

  return <PreviewIdentityProvider scope={initialUserId ?? (preview ? "preview" : null)}>{children}</PreviewIdentityProvider>;
}
