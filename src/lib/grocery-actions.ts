import type { RichGroceryItem } from "@/lib/use-grocery-list";

/**
 * Grocery writes that report success only after the save succeeded (lead
 * decision F). The store puts the list back when a save fails and the page
 * shows the error notice; these never show a success toast in that case.
 */
export type GroceryWriteDeps = {
  items: () => RichGroceryItem[];
  save: (next: RichGroceryItem[]) => Promise<boolean>;
  showUndo: (message: string, onUndo: () => void) => void;
};

export async function removeGroceryItem(deps: GroceryWriteDeps, itemId: string) {
  const before = deps.items();
  const index = before.findIndex((item) => item.id === itemId);
  const removed = before[index];
  if (!removed) return false;
  if (!(await deps.save(before.filter((item) => item.id !== itemId)))) return false;
  deps.showUndo(`${removed.name} removed`, () => {
    const current = deps.items();
    void deps.save([...current.slice(0, index), removed, ...current.slice(index)]);
  });
  return true;
}

export async function markAllGroceriesShopped(deps: GroceryWriteDeps) {
  const before = deps.items();
  const marked = before.filter((item) => !item.checked && !item.have).length;
  if (marked === 0) return false;
  if (!(await deps.save(before.map((item) => (item.have ? item : { ...item, checked: true }))))) return false;
  deps.showUndo(`${marked} ${marked === 1 ? "item" : "items"} marked shopped`, () => {
    const wasChecked = new Map(before.map((item) => [item.id, item.checked]));
    void deps.save(deps.items().map((item) => ({ ...item, checked: wasChecked.get(item.id) ?? item.checked })));
  });
  return true;
}

export async function restoreGroceryList(deps: GroceryWriteDeps, entry: { itemCount: number; items: RichGroceryItem[] }) {
  const before = deps.items();
  if (!(await deps.save(entry.items))) return false;
  deps.showUndo(`Past list of ${entry.itemCount} ${entry.itemCount === 1 ? "item" : "items"} restored`, () => {
    void deps.save(before);
  });
  return true;
}

export async function setGroceryHave(deps: GroceryWriteDeps, itemId: string, have: boolean) {
  const before = deps.items();
  const item = before.find((candidate) => candidate.id === itemId);
  if (!item) return false;
  if (!(await deps.save(before.map((candidate) => (candidate.id === itemId ? { ...candidate, have } : candidate))))) return false;
  deps.showUndo(have ? `${item.name} marked at home` : `${item.name} back on the trip`, () => {
    void deps.save(deps.items().map((candidate) => (candidate.id === itemId ? { ...candidate, have: item.have } : candidate)));
  });
  return true;
}

/**
 * Archives the list, then clears it. When the clear does not save, the new
 * Past lists entry is taken back out, so a failed clear leaves no entry.
 */
export async function clearGroceryList<Entry>(
  deps: GroceryWriteDeps & {
    archive: (entry: Entry) => Promise<boolean>;
    unarchive: () => Promise<boolean>;
    makeEntry: (items: RichGroceryItem[]) => Entry;
  },
) {
  const before = deps.items();
  if (before.length === 0) return false;
  if (!(await deps.archive(deps.makeEntry(before)))) return false;
  if (!(await deps.save([]))) {
    await deps.unarchive();
    return false;
  }
  deps.showUndo("List cleared and saved to Past lists", () => {
    void (async () => {
      if (await deps.save(before)) await deps.unarchive();
    })();
  });
  return true;
}

/** Adds one item; the recent-adds shortcut is recorded only after the save worked. */
export async function addGroceryEntry(deps: GroceryWriteDeps & { recordRecent?: (name: string) => void }, item: RichGroceryItem) {
  if (!(await deps.save([item, ...deps.items()]))) return false;
  deps.recordRecent?.(item.name);
  return true;
}
