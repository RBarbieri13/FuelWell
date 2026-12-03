"use client";

export const PREVIEW_COACH_CHAT_SCOPE = "preview";
export const SIGNED_OUT_COACH_CHAT_SCOPE = "signed-out";

const CHAT_KEY_PREFIX = "fuelwell-coach-chat-v1";

let activeCoachChatScope = PREVIEW_COACH_CHAT_SCOPE;
const clearedListeners = new Set<(userId: string) => void>();

export function coachChatStorageKey(scope: string): string {
  return `${CHAT_KEY_PREFIX}:${scope}`;
}

export function getCoachChatScope(): string {
  return activeCoachChatScope;
}

export function setCoachChatScope(scope: string): void {
  activeCoachChatScope = scope || PREVIEW_COACH_CHAT_SCOPE;
}

export function clearCoachChatScope(scope: string): void {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(coachChatStorageKey(scope));
      if (scope === PREVIEW_COACH_CHAT_SCOPE) window.sessionStorage.removeItem(coachChatStorageKey(scope));
    } catch {
      // Cache cleanup must never prevent the caller's primary action.
    }
  }
}

/** A mounted Coach chat listens here so it drops an account the moment its caches are cleared. */
export function onCoachChatCleared(listener: (userId: string) => void): () => void {
  clearedListeners.add(listener);
  return () => {
    clearedListeners.delete(listener);
  };
}

export function clearCoachChatForUser(userId: string): void {
  // Sign-out clears caches before the auth event arrives. Leave the account
  // first and never fall back to the preview scope: preview is the only scope
  // written to the browser, so a reply still streaming for this account would
  // be stored where the next visitor can read it.
  if (activeCoachChatScope === userId) {
    activeCoachChatScope = SIGNED_OUT_COACH_CHAT_SCOPE;
  }
  for (const listener of clearedListeners) {
    try {
      listener(userId);
    } catch {
      // Cache cleanup must never prevent the caller's primary action.
    }
  }
  clearCoachChatScope(userId);
}
