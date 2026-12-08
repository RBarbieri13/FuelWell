import { describe, expect, it, vi } from "vitest";
import {
  addGroceryEntry,
  clearGroceryList,
  markAllGroceriesShopped,
  removeGroceryItem,
  restoreGroceryList,
  setGroceryHave,
} from "@/lib/grocery-actions";
import { recentAddsKeyFor } from "@/lib/grocery-logic";
import type { RichGroceryItem } from "@/lib/use-grocery-list";

function item(id: string, extra: Partial<RichGroceryItem> = {}): RichGroceryItem {
  return { id, name: id, amount: "1 item", category: "Other", source: "Added manually", checked: false, ...extra };
}

/** A store whose saves fail on demand and put the list back, as the real store does. */
function store(initial: RichGroceryItem[], failing: boolean) {
  let items = initial;
  const saves: RichGroceryItem[][] = [];
  const save = vi.fn(async (next: RichGroceryItem[]) => {
    saves.push(next);
    if (failing) return false;
    items = next;
    return true;
  });
  const showUndo = vi.fn();
  return { deps: { items: () => items, save, showUndo }, saves, showUndo, current: () => items };
}

const LIST = [item("Eggs"), item("Oats", { checked: true }), item("Spinach", { have: true })];

describe("no success toast after a failed save (lead decision F)", () => {
  it("remove", async () => {
    const failed = store(LIST, true);
    expect(await removeGroceryItem(failed.deps, "Eggs")).toBe(false);
    expect(failed.showUndo).not.toHaveBeenCalled();
    expect(failed.current()).toEqual(LIST);

    const ok = store(LIST, false);
    expect(await removeGroceryItem(ok.deps, "Eggs")).toBe(true);
    expect(ok.showUndo).toHaveBeenCalledWith("Eggs removed", expect.any(Function));
  });

  it("mark all shopped", async () => {
    const failed = store(LIST, true);
    expect(await markAllGroceriesShopped(failed.deps)).toBe(false);
    expect(failed.showUndo).not.toHaveBeenCalled();
    expect(failed.current()).toEqual(LIST);
  });

  it("restore", async () => {
    const failed = store(LIST, true);
    expect(await restoreGroceryList(failed.deps, { itemCount: 1, items: [item("Rice")] })).toBe(false);
    expect(failed.showUndo).not.toHaveBeenCalled();
    expect(failed.current()).toEqual(LIST);

    const empty = store([], false);
    expect(await restoreGroceryList(empty.deps, { itemCount: 1, items: [item("Rice")] })).toBe(true);
    expect(empty.showUndo).toHaveBeenCalledWith("Past list of 1 item restored", expect.any(Function));
  });

  it("have it", async () => {
    const failed = store(LIST, true);
    expect(await setGroceryHave(failed.deps, "Eggs", true)).toBe(false);
    expect(failed.showUndo).not.toHaveBeenCalled();
  });

  it("add records a recent add only after the save worked", async () => {
    const recordRecent = vi.fn();
    const failed = store(LIST, true);
    expect(await addGroceryEntry({ ...failed.deps, recordRecent }, item("Rice"))).toBe(false);
    expect(recordRecent).not.toHaveBeenCalled();

    const ok = store(LIST, false);
    expect(await addGroceryEntry({ ...ok.deps, recordRecent }, item("Rice"))).toBe(true);
    expect(recordRecent).toHaveBeenCalledWith("Rice");
  });

  describe("clear list", () => {
    function archiveSpy(archiveOk = true) {
      const entries: string[][] = [[]];
      return {
        entries,
        archive: vi.fn(async (entry: string) => {
          if (!archiveOk) return false;
          entries.push([entry, ...entries.at(-1)!]);
          return true;
        }),
        unarchive: vi.fn(async () => {
          entries.push([]);
          return true;
        }),
        makeEntry: (items: RichGroceryItem[]) => `list of ${items.length}`,
      };
    }

    it("leaves no Past lists entry and no toast when the clear did not save", async () => {
      const failed = store(LIST, true);
      const history = archiveSpy();
      expect(await clearGroceryList({ ...failed.deps, ...history })).toBe(false);
      expect(history.unarchive).toHaveBeenCalledTimes(1);
      expect(history.entries.at(-1)).toEqual([]);
      expect(failed.showUndo).not.toHaveBeenCalled();
      expect(failed.current()).toEqual(LIST);
    });

    it("does not clear when the archive did not save", async () => {
      const ok = store(LIST, false);
      const history = archiveSpy(false);
      expect(await clearGroceryList({ ...ok.deps, ...history })).toBe(false);
      expect(ok.saves).toEqual([]);
      expect(ok.showUndo).not.toHaveBeenCalled();
    });

    it("archives, clears, then offers Undo", async () => {
      const ok = store(LIST, false);
      const history = archiveSpy();
      expect(await clearGroceryList({ ...ok.deps, ...history })).toBe(true);
      expect(ok.current()).toEqual([]);
      expect(history.entries.at(-1)).toEqual(["list of 3"]);
      expect(ok.showUndo).toHaveBeenCalledWith("List cleared and saved to Past lists", expect.any(Function));
    });
  });
});

describe("recent adds wait for identity (lead decision H)", () => {
  it("has no key while identity is unknown", () => {
    expect(recentAddsKeyFor({ mode: "unknown", userId: null })).toBeNull();
    expect(recentAddsKeyFor({ mode: "authenticated", userId: null })).toBeNull();
    expect(recentAddsKeyFor({ mode: "anonymous", userId: null })).toBeNull();
    expect(recentAddsKeyFor({ mode: "preview", userId: null })).toBe("fuelwell-grocery-recent-v1:preview");
    expect(recentAddsKeyFor({ mode: "authenticated", userId: "user-a" })).toBe("fuelwell-grocery-recent-v1:user-a");
  });
});
