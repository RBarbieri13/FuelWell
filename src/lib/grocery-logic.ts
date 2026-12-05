import type { PlanGroceryAddition } from "@/lib/meal-plan-logic";
import { inferGroceryCategory, inferGroceryDetails, type GroceryCategory, type RichGroceryItem } from "@/lib/use-grocery-list";

/** Store-walk order, so the list reads as a route through the aisles. */
export const SECTION_ORDER: GroceryCategory[] = ["Protein", "Produce", "Dairy", "Pantry", "Frozen", "Other"];

export const MANUAL_SOURCE = "Added manually";

export const sourceOf = (item: Pick<RichGroceryItem, "source">) => item.source || MANUAL_SOURCE;

/** Items at home are out of the trip: "8 items left of 10" counts only what still has to be bought (PLN-11). */
export function tripCounts(items: readonly RichGroceryItem[]) {
  const trip = items.filter((item) => !item.have);
  const bought = trip.filter((item) => item.checked).length;
  return {
    trip: trip.length,
    bought,
    left: trip.length - bought,
    have: items.length - trip.length,
  };
}

export type SectionGroup = {
  category: GroceryCategory;
  /** Still to buy, in list order. */
  open: RichGroceryItem[];
  /** At home, kept visible but greyed. */
  home: RichGroceryItem[];
  /** In the cart, settled under the open rows. */
  cart: RichGroceryItem[];
  count: ReturnType<typeof tripCounts>;
};

export function sectionGroups(items: readonly RichGroceryItem[]): SectionGroup[] {
  return SECTION_ORDER.map((category) => {
    const rows = items.filter((item) => item.category === category);
    return {
      category,
      open: rows.filter((item) => !item.checked && !item.have),
      home: rows.filter((item) => item.have && !item.checked),
      cart: rows.filter((item) => item.checked),
      count: tripCounts(rows),
    };
  }).filter((group) => group.open.length + group.home.length + group.cart.length > 0);
}

/** "1 bought · 1 at home · 1 to buy", or "1 of 3" when nothing is at home. */
export function sectionCountLabel(count: SectionGroup["count"]) {
  if (count.have === 0) return `${count.bought} of ${count.trip}`;
  return [
    count.bought > 0 && `${count.bought} bought`,
    `${count.have} at home`,
    count.left > 0 && `${count.left} to buy`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** One step up or down on the leading number, keeping the unit ("2 portions" to "3 portions"). */
export function stepAmount(amount: string, delta: number) {
  const match = amount.trim().match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  const current = match ? Number(match[1]) : 1;
  const unit = match ? match[2].trim() : amount.trim() || "item";
  const next = Math.max(0, Math.round((current + delta) * 100) / 100);
  return `${next} ${unit || "item"}`.trim();
}

/** The list as plain text by section, for Copy or the system share sheet (PLN-13). */
export function shareText(items: readonly RichGroceryItem[], mode: "left" | "all") {
  const rows = mode === "left" ? items.filter((item) => !item.checked && !item.have) : items;
  return SECTION_ORDER.flatMap((category) => {
    const inSection = rows.filter((item) => item.category === category);
    if (inSection.length === 0) return [];
    return [
      category,
      ...inSection.map((item) => {
        const line = item.amount ? `${item.name}, ${item.amount}` : item.name;
        return mode === "all" && item.checked ? `${line} (bought)` : mode === "all" && item.have ? `${line} (at home)` : line;
      }),
      "",
    ];
  })
    .join("\n")
    .trim();
}

/* ------------------------------------------------------------ suggestions -- */

export type PlannedSuggestion = { kind: "planned"; name: string; amount: string; category: GroceryCategory; source: string };
export type PastSuggestion = { kind: "past"; name: string; amount: string; category: GroceryCategory; lists: number };
export type AddSuggestion = PlannedSuggestion | PastSuggestion;

const key = (name: string) => name.trim().toLocaleLowerCase();

/** A word in the name starts with what was typed: "chi" finds Chicken and Chia, not Zucchini. */
export function matchesQuery(name: string, query: string) {
  const typed = key(query);
  if (!typed) return false;
  const lower = key(name);
  return lower.startsWith(typed) || lower.split(/[\s,()-]+/).some((word) => word.startsWith(typed));
}

/**
 * Matches for the add field (PLN-08): ingredients the plan still needs, with
 * the plan's amount, then things bought on past lists. Anything already on the
 * list is left out.
 */
export function addSuggestions(
  query: string,
  plan: readonly PlanGroceryAddition[],
  pastLists: readonly { items: readonly RichGroceryItem[] }[],
  current: readonly RichGroceryItem[],
  limit = { planned: 3, past: 2 },
): { planned: PlannedSuggestion[]; past: PastSuggestion[] } {
  const onList = new Set(current.map((item) => key(item.name)));
  const planned = plan
    .filter((item) => !onList.has(key(item.name)) && matchesQuery(item.name, query))
    .slice(0, limit.planned)
    .map((item): PlannedSuggestion => ({
      kind: "planned",
      name: item.name,
      amount: item.amount,
      category: item.category,
      source: item.sources[0] ?? "Meal plan",
    }));
  const taken = new Set([...onList, ...planned.map((item) => key(item.name))]);
  const past = new Map<string, PastSuggestion>();
  for (const list of pastLists) {
    const seen = new Set<string>();
    for (const item of list.items) {
      const name = key(item.name);
      if (taken.has(name) || seen.has(name) || !matchesQuery(item.name, query)) continue;
      seen.add(name);
      const existing = past.get(name);
      if (existing) existing.lists += 1;
      else past.set(name, { kind: "past", name: item.name, amount: item.amount, category: item.category, lists: 1 });
    }
  }
  return {
    planned,
    past: [...past.values()].sort((a, b) => b.lists - a.lists).slice(0, limit.past),
  };
}

/** A manual add: the section is inferred from the words in the name (fault 4). */
export function manualItem(name: string, amount: string, stamp = Date.now()): RichGroceryItem {
  const trimmed = name.trim();
  const finalAmount = amount.trim() || "1 item";
  const category = inferGroceryCategory(trimmed);
  return {
    id: `custom-${stamp.toString(36)}`,
    name: trimmed,
    amount: finalAmount,
    category,
    source: MANUAL_SOURCE,
    checked: false,
    ...inferGroceryDetails(trimmed, finalAmount, category),
  };
}

/* ----------------------------------------------------------- recent adds -- */

const RECENT_PREFIX = "fuelwell-grocery-recent-v1";
const RECENT_LIMIT = 6;

/** Recent manual adds live on this device only; they are a typing shortcut, not list data. */
export function recentAddsKey(userId: string | null) {
  return `${RECENT_PREFIX}:${userId ?? "preview"}`;
}

/**
 * The recent-adds key once identity is known (lead decision H): the preview key
 * only in preview, the user's key once signed in, and none while it is unknown.
 */
export function recentAddsKeyFor(persistence: { mode: string; userId: string | null }): string | null {
  if (persistence.mode === "preview") return recentAddsKey(null);
  if (persistence.mode === "authenticated" && persistence.userId) return recentAddsKey(persistence.userId);
  return null;
}

export function loadRecentAdds(storageKey: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((name): name is string => typeof name === "string").slice(0, RECENT_LIMIT) : [];
  } catch {
    return [];
  }
}

export function withRecentAdd(recent: readonly string[], name: string) {
  const trimmed = name.trim();
  return [trimmed, ...recent.filter((entry) => key(entry) !== key(trimmed))].slice(0, RECENT_LIMIT);
}

export function saveRecentAdds(storageKey: string, recent: readonly string[]) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(recent));
  } catch {
    // Without storage the shortcut simply starts empty next time.
  }
}
