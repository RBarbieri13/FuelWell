import { afterEach, describe, expect, it, vi } from "vitest";
import { todayIsoDate } from "@/lib/fuelwell-data";

const date = todayIsoDate();
const REVISION = "rev-1";

function item(id: string, name: string) {
  return { id, name, amount: "1 item", quantity: "1 item", category: "Other" as const, source: "Added manually", checked: false };
}

const SAVED = [
  item("11111111-1111-4111-8111-111111111111", "Eggs"),
  item("22222222-2222-4222-8222-222222222222", "Oats"),
  item("33333333-3333-4333-8333-333333333333", "Spinach"),
];
const MILK = item("custom-milk", "Milk");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => { resolve = res; });
  return { promise, resolve };
}

// An account with Eggs, Oats and Spinach saved. `read` answers each GET; a PUT
// is recorded and echoed back the way the route does.
function server(read: () => Promise<Response> | Response) {
  const puts: { items: { name: string }[]; revision: string | null }[] = [];
  let reads = 0;
  const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === "PUT") {
      const body = JSON.parse(String(init.body)) as { items: { name: string }[] };
      puts.push({ items: body.items, revision: new Headers(init.headers).get("x-fuelwell-revision") });
      return json({ signedIn: true, userId: "user-a", date, revision: "rev-2", items: body.items });
    }
    reads += 1;
    return read();
  });
  vi.stubGlobal("fetch", fetchMock);
  return { puts, reads: () => reads };
}

const savedList = () => json({ signedIn: true, userId: "user-a", date, revision: REVISION, items: SAVED });
const unavailable = () => json({ error: "Account identity is unavailable right now. Try again shortly." }, 503);

async function signedInStore() {
  vi.stubGlobal("window", { localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } });
  const identity = await import("@/lib/profile-preferences");
  const store = await import("@/lib/use-grocery-list");
  identity.synchronizeIdentityScope({ mode: "authenticated", userId: "user-a" });
  return store;
}

const names = (items: { name: string }[]) => items.map((entry) => entry.name);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("DAT-09.01 grocery list is never saved before it has loaded", () => {
  it("refuses a write after the load failed, and keeps the saved list when the retry loads it", async () => {
    let failing = true;
    const api = server(() => (failing ? unavailable() : savedList()));
    const store = await signedInStore();

    expect(await store.initializeGroceryList()).toBe(false);
    expect(store.getGrocerySnapshot()).toMatchObject({
      items: [],
      persistence: { mode: "unknown", status: "error", error: expect.stringMatching(/identity is unavailable/) },
    });

    // The page shows an empty list, so "add Milk" arrives as the whole list [Milk].
    failing = false;
    const result = await store.setGroceryItems([MILK, ...store.getGrocerySnapshot().items]);
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/has not loaded/) });
    expect(api.puts).toEqual([]);

    expect(await store.initializeGroceryList()).toBe(true);
    expect(names(store.getGrocerySnapshot().items)).toEqual(["Eggs", "Oats", "Spinach"]);
    expect(api.puts).toEqual([]);

    const added = await store.setGroceryItems([MILK, ...store.getGrocerySnapshot().items]);
    expect(added.ok).toBe(true);
    expect(api.puts).toHaveLength(1);
    expect(names(api.puts[0].items)).toEqual(["Milk", "Eggs", "Oats", "Spinach"]);
    expect(api.puts[0].revision).toBe(REVISION);
  });

  it("refuses a write made while the first load is still in flight", async () => {
    const firstRead = deferred<Response>();
    const api = server(() => firstRead.promise);
    const store = await signedInStore();

    const loading = store.initializeGroceryList();
    expect(store.getGrocerySnapshot().persistence).toMatchObject({ mode: "unknown", status: "loading" });
    const pending = store.setGroceryItems([MILK, ...store.getGrocerySnapshot().items]);

    firstRead.resolve(savedList());
    expect(await loading).toBe(true);
    expect(await pending).toEqual({ ok: false, error: expect.stringMatching(/has not loaded/) });
    expect(api.puts).toEqual([]);
    expect(api.reads()).toBe(1);
    expect(names(store.getGrocerySnapshot().items)).toEqual(["Eggs", "Oats", "Spinach"]);
  });

  it("refuses a Coach grocery change over a list that failed to load", async () => {
    const api = server(unavailable);
    const store = await signedInStore();
    expect(await store.initializeGroceryList()).toBe(false);

    const result = await store.applyCoachGrocery([{ id: "coach-milk", name: "Milk", checked: false }]);
    expect(result.ok).toBe(false);
    expect(api.puts).toEqual([]);
    expect(api.reads()).toBe(1);
  });

  it("keeps a loaded list writable after a later refresh fails", async () => {
    let failing = false;
    const api = server(() => (failing ? unavailable() : savedList()));
    const store = await signedInStore();
    expect(await store.initializeGroceryList()).toBe(true);

    failing = true;
    expect(await store.initializeGroceryList(true)).toBe(false);
    expect(names(store.getGrocerySnapshot().items)).toEqual(["Eggs", "Oats", "Spinach"]);

    const added = await store.setGroceryItems([MILK, ...store.getGrocerySnapshot().items]);
    expect(added.ok).toBe(true);
    expect(names(api.puts[0].items)).toEqual(["Milk", "Eggs", "Oats", "Spinach"]);
  });
});
