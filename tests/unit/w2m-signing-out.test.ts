import { afterEach, describe, expect, it, vi } from "vitest";
import { beginSignOut, endSignOut, isSigningOut } from "@/components/layout/signing-out";
import { clearUserScopedIdentityCaches } from "@/lib/profile-preferences";
import { newSession, sessionStorageKey, writeSession } from "@/lib/workout-session";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  get length() { return this.values.size; }
}

// The live workout's save effect, as written in live-workout-session.tsx.
function liveSave(scope: string | null, workoutId: string, state = newSession(1_000)) {
  const key = scope ? sessionStorageKey(scope, workoutId) : null;
  if (key && !isSigningOut(scope)) writeSession(key, state);
}

afterEach(() => {
  endSignOut();
  vi.unstubAllGlobals();
});

describe("signing-out guard for the live workout", () => {
  it("a state change after sign-out cleared the keys does not write the session back", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
    liveSave("user-1", "upper-push-base");
    expect(storage.getItem(sessionStorageKey("user-1", "upper-push-base"))).not.toBeNull();

    beginSignOut("user-1");
    clearUserScopedIdentityCaches("user-1");
    expect(storage.getItem(sessionStorageKey("user-1", "upper-push-base"))).toBeNull();

    liveSave("user-1", "upper-push-base", newSession(2_000));
    expect(storage.getItem(sessionStorageKey("user-1", "upper-push-base"))).toBeNull();
  });

  it("only blocks the account that is signing out", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
    beginSignOut("user-1");
    liveSave("user-10", "upper-push-base");
    expect(storage.getItem(sessionStorageKey("user-10", "upper-push-base"))).not.toBeNull();
    expect(isSigningOut(null)).toBe(false);
  });

  it("saves again once the shell mounts for the next sign-in", () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
    beginSignOut("user-1");
    endSignOut();
    liveSave("user-1", "upper-push-base");
    expect(storage.getItem(sessionStorageKey("user-1", "upper-push-base"))).not.toBeNull();
  });
});
