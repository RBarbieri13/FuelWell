// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import GroceryListPage from "@/app/app/grocery-list/page";
import { IdentityStoreBoundary } from "@/components/auth/identity-store-boundary";
import { todayIsoDate } from "@/lib/fuelwell-data";
import { synchronizeIdentityScope } from "@/lib/profile-preferences";

const date = todayIsoDate();

function item(id: string, name: string) {
  return { id, name, amount: "1 item", quantity: "1 item", category: "Other", source: "Added manually", checked: false };
}
const SAVED = [
  item("11111111-1111-4111-8111-111111111111", "Eggs"),
  item("22222222-2222-4222-8222-222222222222", "Oats"),
  item("33333333-3333-4333-8333-333333333333", "Spinach"),
];
const PAST_LIST = { id: "list-old", savedAt: "2026-11-20T10:00:00.000Z", itemCount: 1, checkedCount: 1, items: [item("44444444-4444-4444-8444-444444444444", "Rice")] };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const unavailable = () => json({ error: "Account identity is unavailable right now. Try again shortly." }, 503);

type Answer = () => Response | Promise<Response>;

// A signed-in account with a saved list and one past list. Each read can be
// made to fail; every write is recorded and echoed the way the routes do.
function server() {
  const answers: { list: Answer; history: Answer } = {
    list: () => json({ signedIn: true, userId: "user-a", date, revision: "rev-1", items: SAVED }),
    history: () => json({ userId: "user-a", history: [PAST_LIST] }),
  };
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input), "https://fuelwell.test").pathname;
    const method = init?.method ?? "GET";
    if (method !== "GET") {
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      writes.push({ path, body });
      if (path === "/api/grocery-list") return json({ signedIn: true, userId: "user-a", date, revision: "rev-2", items: body.items });
      if (path === "/api/user-state/grocery-history") return json({ userId: "user-a", history: body.history });
      return unavailable();
    }
    if (path === "/api/grocery-list") return answers.list();
    if (path === "/api/user-state/grocery-history") return answers.history();
    return unavailable();
  }));
  return { answers, writes };
}

const settle = async () => {
  await act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

async function openPage() {
  render(
    <IdentityStoreBoundary initialUserId="user-a" preview={false} observeAuth>
      <GroceryListPage />
    </IdentityStoreBoundary>,
  );
  await settle();
}

const button = (name: RegExp) => screen.queryByRole("button", { name });
const listedNames = () =>
  within(screen.getByTestId("mobile-grocery-list")).getAllByTestId("mobile-grocery-name").map((node) => (node as HTMLInputElement).value);

beforeEach(() => {
  auth.down = false;
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "test-anon-key");
});

afterEach(() => {
  cleanup();
  // The stores are module state: leave them reset so the next page loads afresh.
  synchronizeIdentityScope({ mode: "anonymous" });
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("DAT-09.01 grocery list page while the list is unavailable", () => {
  it("shows the load error with a retry and offers no write until the retry has loaded the list", async () => {
    const api = server();
    api.answers.list = unavailable;
    await openPage();

    expect(screen.getByRole("heading", { name: "Your grocery list did not load." })).toBeTruthy();
    expect(screen.getAllByRole("alert").map((node) => node.textContent).join(" ")).toMatch(/identity is unavailable/);
    expect(screen.queryByText("List cleared.")).toBeNull();
    expect(screen.queryByLabelText("Item")).toBeNull();
    expect(button(/^Add item$/)).toBeNull();
    expect((button(/Mark all shopped/) as HTMLButtonElement).disabled).toBe(true);
    expect((button(/Clear list/) as HTMLButtonElement).disabled).toBe(true);
    expect((button(/Restore list of 1 items/) as HTMLButtonElement).disabled).toBe(true);
    expect(api.writes).toEqual([]);

    api.answers.list = () => json({ signedIn: true, userId: "user-a", date, revision: "rev-1", items: SAVED });
    fireEvent.click(button(/^Try again$/)!);
    await settle();

    expect(screen.queryByRole("heading", { name: "Your grocery list did not load." })).toBeNull();
    expect(listedNames()).toEqual(["Eggs", "Oats", "Spinach"]);
    expect(api.writes).toEqual([]);

    fireEvent.change(screen.getByLabelText("Item"), { target: { value: "Milk" } });
    fireEvent.click(button(/^Add item$/)!);
    await settle();

    expect(api.writes).toHaveLength(1);
    expect(api.writes[0].path).toBe("/api/grocery-list");
    expect((api.writes[0].body.items as { name: string }[]).map((entry) => entry.name)).toEqual(["Milk", "Eggs", "Oats", "Spinach"]);
  });

  it("offers no write while the first load is still in flight", async () => {
    const api = server();
    let finish!: (response: Response) => void;
    api.answers.list = () => new Promise<Response>((resolve) => { finish = resolve; });
    await openPage();

    expect(screen.getByRole("heading", { name: "Loading your grocery list…" })).toBeTruthy();
    expect(screen.queryByText("List cleared.")).toBeNull();
    expect(screen.queryByLabelText("Item")).toBeNull();
    expect((button(/Restore list of 1 items/) as HTMLButtonElement).disabled).toBe(true);

    finish(json({ signedIn: true, userId: "user-a", date, revision: "rev-1", items: SAVED }));
    await settle();
    expect(listedNames()).toEqual(["Eggs", "Oats", "Spinach"]);
    expect(screen.getByLabelText("Item")).toBeTruthy();
    expect(api.writes).toEqual([]);
  });
});

describe("DAT-09.01 grocery list page while past lists are unavailable", () => {
  const historyWrites = (api: ReturnType<typeof server>) =>
    api.writes.filter((write) => write.path === "/api/user-state/grocery-history");

  async function clearList() {
    fireEvent.click(button(/Clear list/)!);
    fireEvent.click(button(/Yes, clear list/)!);
    await settle();
  }

  it("does not archive over past lists that failed to load, and archives on top of them after a retry", async () => {
    const api = server();
    api.answers.history = unavailable;
    await openPage();

    expect(listedNames()).toEqual(["Eggs", "Oats", "Spinach"]);
    expect(screen.getAllByRole("alert").map((node) => node.textContent).join(" ")).toMatch(/identity is unavailable/);

    await clearList();
    expect(api.writes).toEqual([]);
    expect(listedNames()).toEqual(["Eggs", "Oats", "Spinach"]);
    expect(screen.getByText("Your past lists have not loaded, so this list was not cleared.")).toBeTruthy();

    api.answers.history = () => json({ userId: "user-a", history: [PAST_LIST] });
    fireEvent.click(button(/^Try again$/)!);
    await settle();
    expect(button(/Restore list of 1 items/)).toBeTruthy();
    expect(api.writes).toEqual([]);

    fireEvent.click(button(/^Cancel$/)!);
    await clearList();
    expect(historyWrites(api)).toHaveLength(1);
    const archived = historyWrites(api)[0].body as { history: { id: string; itemCount: number }[]; expectedUserId: string };
    expect(archived.expectedUserId).toBe("user-a");
    expect(archived.history.map((entry) => entry.itemCount)).toEqual([3, 1]);
    expect(archived.history[1].id).toBe("list-old");
    expect(api.writes.at(-1)).toMatchObject({ path: "/api/grocery-list", body: { items: [] } });
  });

  it("does not read or archive past lists while the browser cannot confirm the account, and does not ask for a new sign-in", async () => {
    const api = server();
    const historyReads = () => vi.mocked(fetch).mock.calls
      .filter(([input]) => String(input).includes("/api/user-state/grocery-history")).length;
    auth.down = true;
    await openPage();

    expect(document.documentElement.style.visibility).not.toBe("hidden");
    expect(listedNames()).toEqual(["Eggs", "Oats", "Spinach"]);
    expect(historyReads()).toBe(0);
    const alerts = screen.getAllByRole("alert").map((node) => node.textContent).join(" ");
    expect(alerts).toMatch(/could not confirm your account/);
    expect(alerts).not.toMatch(/sign in|expired/i);
    expect(button(/Restore list/)).toBeNull();

    await clearList();
    expect(api.writes).toEqual([]);
    expect(listedNames()).toEqual(["Eggs", "Oats", "Spinach"]);
    expect(screen.getByText("Your past lists have not loaded, so this list was not cleared.")).toBeTruthy();

    auth.down = false;
    fireEvent.click(button(/^Try again$/)!);
    await settle();
    expect(historyReads()).toBe(1);
    expect(button(/Restore list of 1 items/)).toBeTruthy();
    expect(api.writes).toEqual([]);
  });

  it("does not archive while past lists are still loading", async () => {
    const api = server();
    api.answers.history = () => new Promise<Response>(() => {});
    await openPage();

    expect(screen.getByText("Loading your saved grocery history…")).toBeTruthy();
    await clearList();
    expect(api.writes).toEqual([]);
    expect(screen.getByText("Your past lists have not loaded, so this list was not cleared.")).toBeTruthy();
    expect(listedNames()).toEqual(["Eggs", "Oats", "Spinach"]);
  });
});
