"use client";

import { useLayoutEffect, type ReactNode } from "react";
import { seedClientIdentity, subscribeAuthenticatedUserIds, type IdentityEventSource } from "@/lib/client-identity";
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
    seedClientIdentity(initialUserId);
    synchronizeIdentityScope(initialUserId
      ? { mode: "authenticated", userId: initialUserId }
      : { mode: preview ? "preview" : "anonymous" });
    if (!observeAuth) return () => seedClientIdentity(undefined);

    // Server-rendered content and unsaved form inputs belong to the original
    // session too. A document navigation clears them and the router cache.
    // A lookup that failed is not a change: the page keeps the account the
    // server resolved until the auth client is sure of another answer.
    const unsubscribe = subscribeAuthenticatedUserIds(
      createClient() as unknown as IdentityEventSource,
      (userId) => {
        if (userId === initialUserId) return;
        synchronizeIdentityScope({ mode: "anonymous" });
        document.documentElement.style.visibility = "hidden";
        if (userId) window.location.reload();
        else window.location.replace("/login");
      },
    );
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) window.location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      unsubscribe();
      window.removeEventListener("pageshow", restore);
      seedClientIdentity(undefined);
    };
  }, [initialUserId, observeAuth, preview]);

  return <PreviewIdentityProvider scope={initialUserId ?? (preview ? "preview" : null)}>{children}</PreviewIdentityProvider>;
}
