// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Session = { user: { id: string } } | null;
type Lookup = { data: { user: { id: string } | null }; error: unknown };

const authError = (name: string, status?: number) => Object.assign(new Error(name), { name, status });
const NETWORK_DOWN = authError("AuthRetryableFetchError", 0);
const SESSION_MISSING = authError("AuthSessionMissingError", 400);

// The browser auth client. `initial` is what it reports once it has tried to
// load its stored session; auth-js reports a session it failed to load as none.
const auth = vi.hoisted(() => ({
  initial: null as Session,
  lookup: (): Lookup => ({ data: { user: null }, error: null }),
  lookups: 0,
  listeners: [] as ((event: string, session: Session) => void)[],
  signOut: 0,
  profileWrites: 0,
}));
const router = vi.hoisted(() => ({ pushed: [] as string[] }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => { auth.lookups += 1; return auth.lookup(); },
      onAuthStateChange: (callback: (event: string, session: Session) => void) => {
        auth.listeners.push(callback);
        void Promise.resolve().then(() => callback("INITIAL_SESSION", auth.initial));
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
      signOut: async () => { auth.signOut += 1; return { error: null }; },
    },
    from: () => {
      auth.profileWrites += 1;
      throw new Error("no profile write is expected in these tests");
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: (href: string) => { router.pushed.push(href); }, refresh: () => {}, replace: () => {} }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { ProfileClient } from "@/app/app/profile/profile-client";
import { IdentityStoreBoundary } from "@/components/auth/identity-store-boundary";
import { UserMenu } from "@/components/layout/user-menu";
import { IDENTITY_UNAVAILABLE_MESSAGE, IDENTITY_UNCONFIRMED_NOTICE } from "@/lib/client-identity";
import { todayIsoDate } from "@/lib/fuelwell-data";
import { PreferencesSync } from "@/lib/preferences-sync";
import { preferenceStorageKey, synchronizeIdentityScope } from "@/lib/profile-preferences";
import { getPreferences, getPreferencesStoreSnapshot, toggleLike } from "@/lib/use-preferences";

const SAVED = { likes: ["salmon"], dislikes: [], diets: [], allergies: ["Peanuts"] };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function server() {
  const writes: Record<string, unknown>[] = [];
  let reads = 0;
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "https://fuelwell.test").pathname;
    if (path !== "/api/user-state/preferences") return json({ error: "not available in this test" }, 503);
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body)) as { preferences?: unknown; expectedUserId: string };
      writes.push(body);
      return json({ preferences: body.preferences ?? SAVED, units: "metric", userId: "user-a" });
    }
    reads += 1;
    return json({ preferences: SAVED, units: "metric", userId: "user-a" });
  }));
  return { writes, reads: () => reads };
}

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

async function renderSignedIn(children: ReactNode) {
  render(
    <IdentityStoreBoundary initialUserId="user-a" preview={false} observeAuth>
      {children}
    </IdentityStoreBoundary>,
  );
  await settle();
}

const leftThePage = () => document.documentElement.style.visibility === "hidden";

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
  auth.initial = { user: { id: "user-a" } };
  auth.lookup = () => ({ data: { user: { id: "user-a" } }, error: null });
  auth.lookups = 0;
  auth.listeners = [];
  auth.signOut = 0;
  auth.profileWrites = 0;
  router.pushed = [];
});

afterEach(() => {
  cleanup();
  synchronizeIdentityScope({ mode: "anonymous" });
  document.documentElement.style.visibility = "";
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("DAT-09.01 a failed browser lookup inside the signed-in app", () => {
  it("reads and saves nothing, adopts no local data and does not say the session expired", async () => {
    const api = server();
    localStorage.setItem(preferenceStorageKey("user-a"), JSON.stringify({ likes: ["LOCAL ONLY"] }));
    auth.initial = null;
    auth.lookup = () => ({ data: { user: null }, error: NETWORK_DOWN });
    await renderSignedIn(<PreferencesSync />);

    expect(auth.lookups).toBeGreaterThan(0);
    expect(leftThePage()).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
    expect(getPreferences()).toEqual({ likes: [], dislikes: [], diets: [], allergies: [] });
    expect(screen.getByRole("alert").textContent).toContain(IDENTITY_UNCONFIRMED_NOTICE);

    await act(async () => { expect(await toggleLike("tofu")).toBe(false); });
    expect(fetch).not.toHaveBeenCalled();
    expect(api.writes).toEqual([]);
    expect(getPreferences().likes).toEqual([]);
    expect(screen.getByRole("alert").textContent).not.toMatch(/sign in|session|expired/i);
    expect(leftThePage()).toBe(false);

    // The auth client recovers: the document loads and saves go through again.
    auth.lookup = () => ({ data: { user: { id: "user-a" } }, error: null });
    await act(async () => { auth.listeners.forEach((listener) => listener("TOKEN_REFRESHED", { user: { id: "user-a" } })); });
    await settle();
    expect(api.reads()).toBe(1);
    expect(getPreferences()).toEqual(SAVED);
    expect(screen.queryByRole("alert")).toBeNull();
    await act(async () => { expect(await toggleLike("tofu")).toBe(true); });
    expect(api.writes).toEqual([{ preferences: { ...SAVED, likes: ["salmon", "tofu"] }, expectedUserId: "user-a" }]);
  });

  it("signs the stores out and leaves the page when the browser has no session at all", async () => {
    const api = server();
    auth.initial = null;
    auth.lookup = () => ({ data: { user: null }, error: SESSION_MISSING });
    await renderSignedIn(<PreferencesSync />);

    expect(leftThePage()).toBe(true);
    await act(async () => { expect(await toggleLike("tofu")).toBe(false); });
    expect(getPreferencesStoreSnapshot().persistenceError).toBe("Sign in again before changing preferences.");
    expect(api.writes).toEqual([]);
  });

  it("leaves the page when another account signs in", async () => {
    server();
    auth.initial = { user: { id: "user-b" } };
    await renderSignedIn(<PreferencesSync />);
    expect(leftThePage()).toBe(true);
  });
});

describe("DAT-09.01 sign-out from the menu", () => {
  // The account menu is a bottom sheet under md and a popover above it; jsdom
  // has no matchMedia, so answer "phone".
  beforeEach(() => {
    window.matchMedia = ((query: string) => ({
      matches: false, media: query, onchange: null,
      addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
    })) as typeof window.matchMedia;
  });

  it("clears the signed-in account's browser caches even when the lookup would fail", async () => {
    server();
    const date = todayIsoDate();
    localStorage.setItem(preferenceStorageKey("user-a"), "{}");
    localStorage.setItem(`fuelwell-grocery-user-v2:user-a:${date}`, "[]");
    localStorage.setItem(`fuelwell-grocery-user-v2:user-b:${date}`, "[]");
    auth.lookup = () => ({ data: { user: null }, error: NETWORK_DOWN });
    await renderSignedIn(<UserMenu session="authenticated" />);

    fireEvent.click(screen.getByRole("button", { name: "Open user settings menu" }));
    await settle();
    fireEvent.click(screen.getByRole("button", { name: /Sign out/ }));
    await settle();
    fireEvent.click(within(screen.getByRole("dialog", { name: "Sign out on this device?" })).getByRole("button", { name: "Sign out" }));
    await settle();

    expect(localStorage.getItem(preferenceStorageKey("user-a"))).toBeNull();
    expect(localStorage.getItem(`fuelwell-grocery-user-v2:user-a:${date}`)).toBeNull();
    expect(localStorage.getItem(`fuelwell-grocery-user-v2:user-b:${date}`)).toBe("[]");
    expect(auth.signOut).toBe(1);
    expect(router.pushed).toEqual(["/login"]);
  });
});

describe("DAT-09.01 the check before a profile write", () => {
  const profile = (
    <ProfileClient
      email="owner@example.test"
      displayName="Sam"
      calorieTarget={2200}
      proteinTarget={160}
      carbsTarget={220}
      fatTarget={70}
      goal="maintain"
      activityLevel="moderate"
      weightKg={80}
      heightCm={180}
      onboardingComplete
    />
  );

  async function saveName() {
    await renderSignedIn(profile);
    fireEvent.click(screen.getByRole("button", { name: "Edit name" }));
    fireEvent.click(screen.getByRole("button", { name: "Save name" }));
    await settle();
  }

  it("asks for a retry, not a new sign-in, when the lookup fails, and writes nothing", async () => {
    server();
    auth.lookup = () => ({ data: { user: null }, error: NETWORK_DOWN });
    await saveName();
    expect(screen.getByText(IDENTITY_UNAVAILABLE_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(/session expired/)).toBeNull();
    expect(auth.profileWrites).toBe(0);
  });

  it.each([
    ["there is no session", (): Lookup => ({ data: { user: null }, error: SESSION_MISSING })],
    ["another account is signed in", (): Lookup => ({ data: { user: { id: "user-b" } }, error: null })],
  ])("says the session expired and writes nothing when %s", async (_label, lookup) => {
    server();
    auth.lookup = lookup;
    await saveName();
    expect(screen.getByText("Your session expired. Please sign in again.")).toBeTruthy();
    expect(auth.profileWrites).toBe(0);
  });
});
