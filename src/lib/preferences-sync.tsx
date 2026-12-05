"use client";

import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import { useEffect } from "react";
import {
  IDENTITY_UNAVAILABLE_MESSAGE,
  IDENTITY_UNCONFIRMED_NOTICE,
  subscribeAuthenticatedUserIds,
  type IdentityEventSource,
} from "@/lib/client-identity";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/preview-session";
import {
  configurePreferencesPersistence,
  configurePreviewPreferences,
  configureSignedOutPreferences,
  hydratePreferencesFromServer,
  reportPreferencesPersistenceError,
  usePreferences,
  type PreferenceState,
} from "@/lib/use-preferences";
import {
  configurePreviewUnits,
  configureSignedOutUnits,
  configureUnitsPersistence,
  hydrateUnitsFromServer,
  reportUnitsPersistenceError,
  useUnits,
  type UnitSystem,
} from "@/components/settings/use-units";
import {
  assertAuthenticatedResponseOwner,
  resolveStorageAuthorityMode,
} from "@/lib/authenticated-storage-types";

type PreferenceDocument = Record<string, unknown>;
// Kept here for the modules that import it from this file.
export { subscribeAuthenticatedUserIds };

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export function preferenceStateFromDocument(document: PreferenceDocument): PreferenceState {
  return {
    likes: stringArray(document.likes),
    dislikes: stringArray(document.dislikes),
    diets: stringArray(document.diets) as PreferenceState["diets"],
    allergies: stringArray(document.allergies),
  };
}

export function mergePreferenceStateIntoDocument(
  document: PreferenceDocument,
  preferences: PreferenceState,
): PreferenceDocument {
  return {
    ...document,
    likes: [...preferences.likes],
    dislikes: [...preferences.dislikes],
    diets: [...preferences.diets],
    allergies: [...preferences.allergies],
  };
}

async function responseJson<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(typeof body.error === "string" ? body.error : "Server could not save this change.");
  }
  return body as T;
}

export function PreferencesSync() {
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const preferences = usePreferences();
  const units = useUnits();

  useEffect(() => {
    let cancelled = false;
    let syncGeneration = 0;
    let readController: AbortController | null = null;
    let activeUserId: string | null | undefined;
    const authorityMode = resolveStorageAuthorityMode(preview, hasSupabaseConfig());
    if (authorityMode === "preview") {
      configurePreviewPreferences();
      configurePreviewUnits();
      return undefined;
    }
    if (authorityMode === "unavailable") {
      configureSignedOutPreferences();
      configureSignedOutUnits();
      reportPreferencesPersistenceError("Secure preference storage is unavailable. Refresh after the connection is restored.");
      reportUnitsPersistenceError("Secure unit storage is unavailable. Refresh after the connection is restored.");
      return undefined;
    }

    const supabase = createClient();
    async function syncUser(userId: string | null) {
      if (userId === activeUserId) return;
      activeUserId = userId;
      const generation = ++syncGeneration;
      readController?.abort();
      readController = new AbortController();
      if (!userId) {
        configureSignedOutPreferences();
        configureSignedOutUnits();
        return;
      }
      configurePreferencesPersistence(userId, async (next) => {
        const response = await fetch("/api/user-state/preferences", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ preferences: next, expectedUserId: userId }),
        });
        const document = await responseJson<{ preferences: PreferenceState; userId: string }>(response);
        assertAuthenticatedResponseOwner(document, userId);
        return document.preferences;
      });
      configureUnitsPersistence(userId, async (next) => {
        const response = await fetch("/api/user-state/preferences", {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ units: next, expectedUserId: userId }),
        });
        const document = await responseJson<{ units: UnitSystem; userId: string }>(response);
        assertAuthenticatedResponseOwner(document, userId);
        return document.units;
      });
      try {
        const response = await fetch("/api/user-state/preferences", {
          cache: "no-store",
          signal: readController.signal,
        });
        const document = await responseJson<{
          preferences: PreferenceState;
          units: UnitSystem;
          userId: string;
        }>(response);
        if (cancelled || generation !== syncGeneration) return;
        assertAuthenticatedResponseOwner(document, userId);
        hydratePreferencesFromServer(document.preferences, userId);
        hydrateUnitsFromServer(document.units, userId);
      } catch (error) {
        if (cancelled || generation !== syncGeneration || (error instanceof Error && error.name === "AbortError")) return;
        const message = error instanceof Error ? error.message : "Unable to load your saved preferences.";
        reportPreferencesPersistenceError(`${message} Refresh to retry.`);
        reportUnitsPersistenceError(`${message} Refresh to retry.`);
      }
    }

    // The auth client could not say who is signed in. Nothing is fetched or
    // saved: the stores go read-only for the account the server resolved,
    // without the sign-in prompt, until an auth event confirms the session and
    // syncUser loads the document.
    function holdUntilConfirmed() {
      if (cancelled || activeUserId !== undefined) return;
      const message = `${IDENTITY_UNCONFIRMED_NOTICE}, so your saved preferences were not loaded. Refresh to retry.`;
      if (owner) {
        const refuse = async (): Promise<never> => { throw new Error(IDENTITY_UNAVAILABLE_MESSAGE); };
        configurePreferencesPersistence(owner, refuse);
        configureUnitsPersistence(owner, refuse);
      }
      reportPreferencesPersistenceError(message);
      reportUnitsPersistenceError(message);
    }

    const unsubscribe = subscribeAuthenticatedUserIds(
      supabase as unknown as IdentityEventSource,
      (userId) => { void syncUser(userId); },
      holdUntilConfirmed,
    );
    return () => {
      cancelled = true;
      syncGeneration += 1;
      readController?.abort();
      unsubscribe();
      configureSignedOutPreferences();
      configureSignedOutUnits();
    };
  }, [preview, owner]);

  const message = preferences.persistenceError ?? units.persistenceError;
  if (!message) return null;
  return (
    <div
      role="alert"
      className="fixed bottom-24 right-4 z-50 max-w-sm rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm font-semibold text-accent-700 shadow-e3"
    >
      {message}
    </div>
  );
}
