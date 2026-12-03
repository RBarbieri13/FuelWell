import { afterEach, describe, expect, it, vi } from "vitest";
import { documentSaveTarget, type PreferenceState, type StoredDocumentMode } from "@/lib/use-preferences";
import { PREVIEW_IDENTITY_SCOPE, preferenceStorageKey } from "@/lib/profile-preferences";

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const EMPTY: PreferenceState = { likes: [], dislikes: [], diets: [], allergies: [] };
const SERVER: PreferenceState = { likes: ["salmon"], dislikes: ["olives"], diets: ["high-protein"], allergies: ["Peanuts"] };
const LOAD_ERROR = "Account identity is unavailable right now. Try again shortly. Refresh to retry.";

async function freshStore() {
  vi.resetModules();
  const store = await import("@/lib/use-preferences");
  const writer = vi.fn(async (next: PreferenceState) => next);
  return { store, writer };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("documentSaveTarget", () => {
  it.each<[StoredDocumentMode, ReturnType<typeof documentSaveTarget>]>([
    ["loading", null],
    ["failed", null],
    ["signed-out", null],
    ["server", "server"],
    ["preview", "browser"],
  ])("a document in %s mode saves to %s", (mode, target) => {
    expect(documentSaveTarget(mode)).toBe(target);
  });

  // The onboarding draft and grocery history pages hold exactly this mode and
  // ask this function before every save, autosave included.
  it("keeps a page read-only from a failed load until a retry has loaded the document", () => {
    const afterLoad = (ok: boolean): StoredDocumentMode => (ok ? "server" : "failed");
    const visit: StoredDocumentMode[] = ["loading", afterLoad(false), "loading", afterLoad(true)];
    expect(visit.map(documentSaveTarget)).toEqual([null, null, null, "server"]);
  });
});

describe("preferences store", () => {
  it("does not save an edit made after the load failed", async () => {
    const { store, writer } = await freshStore();
    store.configurePreferencesPersistence("user-a", writer);
    store.reportPreferencesPersistenceError(LOAD_ERROR);

    expect(await store.toggleLike("tofu")).toBe(false);
    expect(await store.mergePreferences({ allergies: ["Soy"] })).toBe(false);
    expect(writer).not.toHaveBeenCalled();
    expect(store.getPreferences()).toEqual(EMPTY);
    expect(store.getPreferencesStoreSnapshot().persistenceError).toMatch(/did not load/);
    expect(store.getPreferencesStoreSnapshot().pending).toBe(false);
  });

  it("drops an edit made while loading when the load then fails", async () => {
    const { store, writer } = await freshStore();
    store.configurePreferencesPersistence("user-a", writer);
    const saved = store.toggleLike("tofu");
    await Promise.resolve();
    expect(writer).not.toHaveBeenCalled();

    store.reportPreferencesPersistenceError(LOAD_ERROR);
    expect(await saved).toBe(false);
    expect(writer).not.toHaveBeenCalled();
    expect(store.getPreferences()).toEqual(EMPTY);
    expect(store.getPreferencesStoreSnapshot().persistenceError).toBe(LOAD_ERROR);
  });

  it("holds an edit made while loading and saves it on top of the loaded document", async () => {
    const { store, writer } = await freshStore();
    store.configurePreferencesPersistence("user-a", writer);
    const saved = store.toggleLike("tofu");
    await Promise.resolve();
    expect(writer).not.toHaveBeenCalled();

    store.hydratePreferencesFromServer(SERVER, "user-a");
    expect(await saved).toBe(true);
    expect(writer).toHaveBeenCalledTimes(1);
    expect(writer).toHaveBeenCalledWith({ ...SERVER, likes: ["salmon", "tofu"] });
  });

  it("saves again once a retry after a failed load has succeeded", async () => {
    const { store, writer } = await freshStore();
    store.configurePreferencesPersistence("user-a", writer);
    store.reportPreferencesPersistenceError(LOAD_ERROR);
    expect(await store.toggleLike("tofu")).toBe(false);

    // A retry is a fresh sync for the same account: configure, then a load that succeeds.
    store.configurePreferencesPersistence("user-a", writer);
    store.hydratePreferencesFromServer(SERVER, "user-a");
    expect(await store.toggleLike("tofu")).toBe(true);
    expect(writer).toHaveBeenCalledTimes(1);
    expect(writer).toHaveBeenCalledWith({ ...SERVER, likes: ["salmon", "tofu"] });
    expect(store.getPreferencesStoreSnapshot().persistenceError).toBeNull();
  });

  it("stays read-only when the loaded document belongs to another account", async () => {
    const { store, writer } = await freshStore();
    store.configurePreferencesPersistence("user-b", writer);
    store.hydratePreferencesFromServer(SERVER, "user-a");
    void store.toggleLike("tofu");
    await Promise.resolve();
    expect(writer).not.toHaveBeenCalled();
    expect(store.getPreferences().likes).toEqual(["tofu"]);
  });

  it("still refuses a signed-out edit with the sign-in message", async () => {
    const { store, writer } = await freshStore();
    store.configurePreferencesPersistence("user-a", writer);
    store.hydratePreferencesFromServer(SERVER, "user-a");
    store.configureSignedOutPreferences();

    expect(await store.toggleLike("tofu")).toBe(false);
    expect(writer).not.toHaveBeenCalled();
    expect(store.getPreferences()).toEqual(EMPTY);
    expect(store.getPreferencesStoreSnapshot().persistenceError).toBe("Sign in again before changing preferences.");
  });

  it("still saves the preview sample user's edits to the browser only", async () => {
    const storage = new MemoryStorage();
    vi.stubGlobal("window", { localStorage: storage });
    const { store, writer } = await freshStore();
    store.configurePreviewPreferences();

    expect(await store.toggleLike("tofu")).toBe(true);
    expect(writer).not.toHaveBeenCalled();
    expect(store.getPreferences().likes).toEqual(["tofu"]);
    expect(JSON.parse(storage.getItem(preferenceStorageKey(PREVIEW_IDENTITY_SCOPE))!).likes).toEqual(["tofu"]);
  });
});
