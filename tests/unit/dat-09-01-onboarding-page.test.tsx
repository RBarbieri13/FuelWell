// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type AuthCallback = (event: string, session: { user: { id: string } } | null) => void;

// `down` is the browser auth client failing to reach the auth server: the
// lookup errors and auth-js reports the session it could not load as none.
const auth = vi.hoisted(() => ({ down: false }));

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      getUser: async () => auth.down
        ? { data: { user: null }, error: Object.assign(new Error("fetch failed"), { name: "AuthRetryableFetchError", status: 0 }) }
        : { data: { user: { id: "user-a" } }, error: null },
      onAuthStateChange: (callback: AuthCallback) => {
        void Promise.resolve().then(() => callback("INITIAL_SESSION", auth.down ? null : { user: { id: "user-a" } }));
        return { data: { subscription: { unsubscribe: () => {} } } };
      },
    },
  }),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {}, replace: () => {} }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import OnboardingPage from "@/app/app/onboarding/page";
import { IdentityStoreBoundary } from "@/components/auth/identity-store-boundary";
import { synchronizeIdentityScope } from "@/lib/profile-preferences";

// Longer than the page's 450 ms autosave delay.
const AUTOSAVE_WINDOW_MS = 700;
const SAVED_DRAFT = { step: 1, data: { displayName: "Sam", dateOfBirth: "1990-04-02", goal: "maintain" } };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const unavailable = () => json({ error: "Account identity is unavailable right now. Try again shortly." }, 503);

type Draft = { step: number; data: Record<string, unknown> };

// A signed-in account with setup progress saved. The read can be made to
// fail; every write is recorded and acknowledged the way the route does.
function server() {
  const state = { read: (): Response | Promise<Response> => json({ userId: "user-a", draft: SAVED_DRAFT }) };
  const writes: { method: string; draft?: Draft; expectedUserId?: string }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "https://fuelwell.test").pathname;
    if (path !== "/api/user-state/onboarding-draft") return unavailable();
    const method = init?.method ?? "GET";
    if (method === "GET") return state.read();
    const body = JSON.parse(String(init?.body ?? "{}")) as { draft?: Draft; expectedUserId?: string };
    writes.push({ method, ...body });
    return json({ userId: "user-a", draft: body.draft ?? null });
  }));
  return { state, writes };
}

const settle = async (ms = 0) => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
};

async function openPage() {
  render(
    <IdentityStoreBoundary initialUserId="user-a" preview={false} observeAuth>
      <OnboardingPage />
    </IdentityStoreBoundary>,
  );
  await settle();
}

beforeEach(() => {
  // The setup header now holds the account menu, whose sheet reads matchMedia (SHL fix 5D).
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
  }));
  auth.down = false;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
});

afterEach(() => {
  cleanup();
  synchronizeIdentityScope({ mode: "anonymous" });
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("DAT-09.01 onboarding page while saved progress is unavailable", () => {
  it("saves nothing after a failed load, then saves on top of the progress a retry loaded", async () => {
    const api = server();
    api.state.read = unavailable;
    await openPage();

    expect(screen.getByRole("heading", { name: "Your setup progress did not load" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/identity is unavailable/);
    expect(screen.queryByPlaceholderText("Maya")).toBeNull();
    await settle(AUTOSAVE_WINDOW_MS);
    expect(api.writes).toEqual([]);

    api.state.read = () => json({ userId: "user-a", draft: SAVED_DRAFT });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();

    expect(screen.queryByRole("heading", { name: "Your setup progress did not load" })).toBeNull();
    const name = screen.getByPlaceholderText("Maya") as HTMLInputElement;
    expect(name.value).toBe("Sam");

    fireEvent.change(name, { target: { value: "Samantha" } });
    await settle(AUTOSAVE_WINDOW_MS);

    const saved = api.writes.at(-1)!;
    expect(saved).toMatchObject({ method: "PUT", expectedUserId: "user-a", draft: { step: 1 } });
    expect(saved.draft!.data).toMatchObject({ displayName: "Samantha", dateOfBirth: "1990-04-02", goal: "maintain" });
    for (const write of api.writes) {
      expect(write.method).toBe("PUT");
      expect(write.draft!.data.dateOfBirth).toBe("1990-04-02");
    }
  });

  it("reads and saves nothing while the browser cannot confirm the account, and does not say the session expired", async () => {
    const api = server();
    auth.down = true;
    await openPage();

    expect(document.documentElement.style.visibility).not.toBe("hidden");
    expect(screen.getByRole("heading", { name: "Your setup progress did not load" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(/could not confirm your account/);
    expect(screen.getByRole("alert").textContent).not.toMatch(/sign in|expired/i);
    expect(screen.queryByPlaceholderText("Maya")).toBeNull();
    await settle(AUTOSAVE_WINDOW_MS);
    expect(fetch).not.toHaveBeenCalled();
    expect(api.writes).toEqual([]);

    auth.down = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await settle();
    expect((screen.getByPlaceholderText("Maya") as HTMLInputElement).value).toBe("Sam");
    expect(api.writes).toEqual([]);
  });

  it("saves nothing while the first load is still in flight", async () => {
    const api = server();
    api.state.read = () => new Promise<Response>(() => {});
    await openPage();
    await settle(AUTOSAVE_WINDOW_MS);
    expect(api.writes).toEqual([]);
  });
});
