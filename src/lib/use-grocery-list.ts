"use client";

import { deviceTimeZone, observeCalendarDay } from "@/lib/calendar-day";

import { EXPECTED_OWNER_HEADER } from "@/lib/request-owner";

import { useEffect, useSyncExternalStore } from "react";
import { normalizeGroceryInput } from "@/lib/grocery-normalization";
import type { GroceryItem as CoachGroceryItem } from "@/lib/coach/types";
import { todayIsoDate } from "@/lib/fuelwell-data";
import type { IdentityScope } from "@/lib/use-day-log";
import { previewIdentityKey, previewKeySegment, previewSeed } from "@/lib/preview-user-kind";

export type GroceryCategory = "Protein" | "Produce" | "Pantry" | "Dairy" | "Frozen" | "Other";

export type RichGroceryItem = {
  id: string;
  name: string;
  amount: string;
  category: GroceryCategory;
  source: string;
  checked: boolean;
  /** Already in the kitchen: kept on the list but out of the trip count (PLN-11). */
  have?: boolean;
  servingSize?: string;
  classification?: string;
  vitaminBenefit?: string;
  quantity?: string;
};

export type GroceryPersistence = {
  mode: "unknown" | "preview" | "authenticated" | "anonymous";
  status: "idle" | "loading" | "saving" | "saved" | "error";
  userId: string | null;
  error: string | null;
};

export type GroceryMutationResult =
  | { ok: true; value: RichGroceryItem[] }
  | { ok: false; error: string };

type GrocerySnapshot = {
  items: RichGroceryItem[];
  persistence: GroceryPersistence;
};

type GroceryResponse = {
  signedIn: boolean;
  revision?: string;
  userId?: string;
  date?: string;
  items: RichGroceryItem[];
  error?: string;
};

const PREVIEW_CACHE_PREFIX = "fuelwell-grocery-preview-v2";
const USER_CACHE_PREFIX = "fuelwell-grocery-user-v2";
const LEGACY_CACHE_KEY = "fuelwell-grocery-list-v1";
let date = todayIsoDate();
let zone = deviceTimeZone();
let savedRevision: string | undefined;

const SEED: RichGroceryItem[] = [
  { id: "turkey", name: "Lean ground turkey", amount: "1.5 lb", category: "Protein", source: "Turkey Quinoa Bowl", checked: false },
  { id: "salmon", name: "Salmon fillets", amount: "2 portions", category: "Protein", source: "Salmon Dinner", checked: false },
  { id: "greek-yogurt", name: "Plain Greek yogurt", amount: "32 oz", category: "Dairy", source: "Yogurt Berry Crunch", checked: true },
  { id: "eggs", name: "Liquid egg whites", amount: "16 oz", category: "Dairy", source: "Breakfast Wrap", checked: false },
  { id: "sweet-potatoes", name: "Sweet potatoes", amount: "3 medium", category: "Produce", source: "Salmon Dinner", checked: false },
  { id: "berries", name: "Blueberries", amount: "2 cups", category: "Produce", source: "Yogurt Berry Crunch", checked: true },
  { id: "greens", name: "Baby spinach", amount: "1 large box", category: "Produce", source: "Breakfast Wrap", checked: false },
  { id: "quinoa", name: "Quinoa", amount: "1 bag", category: "Pantry", source: "Turkey Quinoa Bowl", checked: false },
  { id: "tortillas", name: "High-fiber tortillas", amount: "1 pack", category: "Pantry", source: "Breakfast Wrap", checked: false },
  { id: "frozen-broccoli", name: "Frozen broccoli florets", amount: "1 bag", category: "Frozen", source: "Backup sides", checked: false },
];

export function inferGroceryDetails(
  name: string,
  amount: string,
  category: GroceryCategory = "Other",
): Pick<RichGroceryItem, "servingSize" | "classification" | "vitaminBenefit" | "quantity"> {
  const lower = name.toLowerCase();
  const quantity = amount.trim() || "1 item";
  const servingSize =
    lower.includes("yogurt") || lower.includes("cottage")
      ? "3/4 cup"
      : lower.includes("salmon") || lower.includes("turkey") || lower.includes("chicken")
        ? "4-6 oz cooked"
        : lower.includes("berries") || lower.includes("spinach") || lower.includes("broccoli")
          ? "1 cup"
          : lower.includes("quinoa") || lower.includes("rice") || lower.includes("oats")
            ? "1/2 cup cooked"
            : "1 serving";
  const classification =
    category === "Protein"
      ? "protein anchor"
      : category === "Produce"
        ? "produce + micronutrients"
        : category === "Dairy"
          ? "calcium + protein"
          : category === "Pantry"
            ? "staple carb or backup"
            : category === "Frozen"
              ? "backup produce"
              : "general grocery";
  const vitaminBenefit =
    lower.includes("spinach") || lower.includes("greens")
      ? "vitamin K, folate, magnesium"
      : lower.includes("berries")
        ? "vitamin C, polyphenols"
        : lower.includes("sweet potato")
          ? "vitamin A, potassium"
          : lower.includes("broccoli")
            ? "vitamin C, fiber"
            : category === "Protein"
              ? "iron, B vitamins, satiety"
              : category === "Dairy"
                ? "calcium, vitamin B12"
                : "supports meal-plan consistency";
  return { servingSize, classification, vitaminBenefit, quantity };
}

// Phrases are checked before single words, so "peanut butter" is not dairy and
// "black pepper" is not produce.
const CATEGORY_PHRASES: Array<[string, GroceryCategory]> = [
  ["ice cream", "Frozen"],
  ["peanut butter", "Pantry"],
  ["almond butter", "Pantry"],
  ["nut butter", "Pantry"],
  ["black pepper", "Pantry"],
  ["red pepper flakes", "Pantry"],
  ["cauliflower rice", "Produce"],
  ["sweet potato", "Produce"],
  ["green beans", "Produce"],
  ["egg noodles", "Pantry"],
  ["protein powder", "Protein"],
  ["coconut milk", "Pantry"],
  ["almond milk", "Dairy"],
  ["oat milk", "Dairy"],
  ["protein granola", "Pantry"],
  ["corn tortilla", "Pantry"],
  ["garlic powder", "Pantry"],
  ["onion powder", "Pantry"],
  ["fish sauce", "Pantry"],
  ["chicken broth", "Pantry"],
  ["chicken stock", "Pantry"],
  ["vegetable broth", "Pantry"],
];

const CATEGORY_WORDS: Array<[GroceryCategory, string[]]> = [
  ["Frozen", ["frozen", "ice"]],
  // A dressing or sauce is a jar on a shelf, whatever fruit or herb it is made with.
  ["Pantry", ["dressing", "glaze", "sauce", "vinaigrette", "seasoning", "marinade", "broth", "stock", "canned", "salsa"]],
  ["Protein", ["chicken", "turkey", "salmon", "beef", "pork", "shrimp", "tuna", "egg", "tofu", "tempeh", "protein", "steak", "cod", "tilapia", "lamb", "bison", "ham", "bacon", "sausage", "seitan", "prawn", "fish", "sirloin", "mince", "meatball"]],
  ["Produce", ["spinach", "broccoli", "berry", "apple", "banana", "greens", "potato", "tomato", "pepper", "lettuce", "orange", "carrot", "cucumber", "avocado", "onion", "garlic", "lemon", "lime", "zucchini", "kale", "cabbage", "mushroom", "celery", "cilantro", "parsley", "basil", "ginger", "mango", "pineapple", "grape", "pear", "peach", "squash", "asparagus", "cauliflower", "eggplant", "arugula", "romaine", "scallion", "jalapeno", "herb", "mint", "dill", "radish", "beet", "edamame", "corn", "pea", "slaw", "kiwi", "melon", "cherry", "plum", "date", "fig", "chive", "shallot", "leek", "fruit", "salsa", "vegetable", "veggie"]],
  ["Dairy", ["yogurt", "milk", "cheese", "cottage", "skyr", "kefir", "butter", "cream", "mozzarella", "parmesan", "feta", "ricotta", "cheddar"]],
  ["Pantry", ["rice", "quinoa", "oat", "oats", "pasta", "tortilla", "bean", "bread", "granola", "cereal", "lentil", "flour", "chickpea", "noodle", "couscous", "barley", "farro", "bulgur", "cracker", "oil", "vinegar", "honey", "syrup", "sauce", "spice", "salt", "cumin", "paprika", "cinnamon", "seed", "nut", "almond", "walnut", "pecan", "cashew", "peanut", "broth", "stock", "wrap", "pita", "bagel", "bun", "muffin", "mustard", "mayo", "ketchup", "hummus", "tahini", "cocoa", "sugar", "raisin", "jam", "toast", "yeast", "turmeric", "cake"]],
];

/** Words in a name, lower case, without punctuation. */
function nameWords(name: string) {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z]+/)
    .filter(Boolean);
}

/** A word matches a keyword as itself, its plural, or a compound ending in it ("blueberries" ends in berry). */
function wordMatches(word: string, keyword: string) {
  if (word === keyword) return true;
  const plurals = [`${keyword}s`, `${keyword}es`];
  if (keyword.endsWith("y")) plurals.push(`${keyword.slice(0, -1)}ies`);
  if (plurals.includes(word)) return true;
  // Compounds only for keywords of five letters or more, so "ice" never matches "rice" and "egg" never "eggplant".
  return keyword.length >= 5 && [keyword, ...plurals].some((form) => word.endsWith(form) && word.length > form.length);
}

export function inferGroceryCategory(name: string): GroceryCategory {
  const words = nameWords(name);
  const joined = ` ${words.join(" ")} `;
  for (const [phrase, category] of CATEGORY_PHRASES) {
    if (joined.includes(` ${phrase} `) || joined.includes(` ${phrase}s `)) return category;
  }
  for (const [category, keywords] of CATEGORY_WORDS) {
    if (words.some((word) => keywords.some((keyword) => wordMatches(word, keyword)))) return category;
  }
  return "Other";
}

function enrichItem(item: RichGroceryItem): RichGroceryItem {
  const normalized = normalizeGroceryInput(item.name, item.quantity ?? item.amount);
  const amount = normalized.quantity ?? (item.amount.trim() || "1 item");
  const inferred = inferGroceryDetails(normalized.name, amount, item.category);
  return {
    ...item,
    name: normalized.name,
    amount,
    servingSize: item.servingSize ?? inferred.servingSize,
    classification: item.classification ?? inferred.classification,
    vitaminBenefit: item.vitaminBenefit ?? inferred.vitaminBenefit,
    quantity: amount,
  };
}

const SERVER_ITEMS = SEED.map(enrichItem);

/** The list a preview device starts from: the sample list for the sample user, empty for a new user. */
export function previewGroceryItems(): RichGroceryItem[] {
  return previewSeed(() => SERVER_ITEMS.map((item) => ({ ...item })), []);
}
let snapshot: GrocerySnapshot = {
  items: [],
  persistence: { mode: "unknown", status: "idle", userId: null, error: null },
};
const serverSnapshot = snapshot;
const listeners = new Set<() => void>();
const idAliases = new Map<string, string>();
let initialized = false;
let activeIdentity: IdentityScope | null = null;
let identityGeneration = 0;
let initializedIdentityKey: string | null = null;
let initializePromise: Promise<boolean> | null = null;
let initializePromiseKey: string | null = null;
let mutationQueue: Promise<void> = Promise.resolve();

function previewCacheKey() {
  return `${PREVIEW_CACHE_PREFIX}${previewKeySegment()}:${date}`;
}

function userCacheKey(userId: string) {
  return `${USER_CACHE_PREFIX}:${userId}:${date}`;
}

function identityKey(identity: IdentityScope | null) {
  if (!identity) return "unknown";
  return identity.mode === "authenticated"
    ? `authenticated:${identity.userId}`
    : identity.mode === "preview" ? previewIdentityKey() : identity.mode;
}

function responseMatchesIdentity(body: GroceryResponse, identity: IdentityScope | null) {
  if (!identity) return true;
  if (identity.mode === "authenticated") {
    return body.signedIn && body.userId === identity.userId;
  }
  return !body.signedIn;
}

function adoptResponseIdentity(body: GroceryResponse) {
  if (activeIdentity) return;
  activeIdentity = body.signedIn && body.userId
    ? { mode: "authenticated", userId: body.userId }
    : { mode: "preview" };
}

function readCache(key: string): RichGroceryItem[] | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(key) ?? "null") as unknown;
    return Array.isArray(parsed) ? (parsed as RichGroceryItem[]).map(enrichItem) : null;
  } catch {
    return null;
  }
}

function writeCache(key: string, items: RichGroceryItem[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(items));
}

function setSnapshot(items: RichGroceryItem[], patch: Partial<GroceryPersistence>) {
  snapshot = {
    items: items.map(enrichItem),
    persistence: { ...snapshot.persistence, ...patch },
  };
  listeners.forEach((listener) => listener());
}

export function resetGroceryListForIdentity(identity: IdentityScope | null, force = false) {
  if (!force && identityKey(activeIdentity) === identityKey(identity)) return;
  activeIdentity = identity;
  savedRevision = undefined;
  identityGeneration += 1;
  initialized = false;
  initializedIdentityKey = null;
  initializePromise = null;
  initializePromiseKey = null;
  mutationQueue = Promise.resolve();
  idAliases.clear();
  setSnapshot([], {
    mode: "unknown",
    status: "idle",
    userId: identity?.mode === "authenticated" ? identity.userId : null,
    error: null,
  });
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Grocery list request failed.";
}

async function readResponse(response: Response): Promise<GroceryResponse> {
  const body = (await response.json()) as GroceryResponse;
  if (!response.ok) throw new Error(body.error || "Grocery list request failed.");
  return body;
}

export function getGrocerySnapshot() {
  return snapshot;
}

export async function initializeGroceryList(refresh = false) {
  const nextDate = todayIsoDate();
  const nextZone = deviceTimeZone();
  if (date !== nextDate || zone !== nextZone) {
    date = nextDate;
    zone = nextZone;
    resetGroceryListForIdentity(activeIdentity, true);
  }
  const requestKey = identityKey(activeIdentity);
  if (!refresh && initialized && initializedIdentityKey === requestKey) return true;
  if (initializePromise && initializePromiseKey === requestKey) {
    if (!refresh) return initializePromise;
    const generation = identityGeneration;
    await initializePromise;
    if (generation !== identityGeneration) return false;
  }
  const requestGeneration = identityGeneration;
  const requestIdentity = activeIdentity;
  const request = (async () => {
    setSnapshot(snapshot.items, { status: "loading", error: null });
    try {
      const body = await readResponse(await fetch(`/api/grocery-list?date=${date}`));
      if (requestGeneration !== identityGeneration) return false;
      if (!responseMatchesIdentity(body, requestIdentity)) {
        throw new Error("Grocery response did not match the active account.");
      }
      adoptResponseIdentity(body);
      savedRevision = body.revision;
      if (body.signedIn && body.userId) {
        const items = body.items.map(enrichItem);
        writeCache(userCacheKey(body.userId), items);
        setSnapshot(items, {
          mode: "authenticated",
          status: "saved",
          userId: body.userId,
          error: null,
        });
      } else {
        const isPreview = activeIdentity?.mode !== "anonymous";
        const signedOutItems = isPreview
          ? readCache(previewCacheKey()) ?? (previewKeySegment() ? null : readCache(LEGACY_CACHE_KEY)) ?? previewGroceryItems()
          : [];
        if (isPreview) writeCache(previewCacheKey(), signedOutItems);
        setSnapshot(signedOutItems, {
          mode: isPreview ? "preview" : "anonymous",
          status: "saved",
          userId: null,
          error: null,
        });
      }
      initialized = true;
      initializedIdentityKey = identityKey(activeIdentity);
      return true;
    } catch (error) {
      if (requestGeneration !== identityGeneration) return false;
      setSnapshot(snapshot.items, { status: "error", error: errorText(error) });
      return false;
    }
  })();
  initializePromise = request;
  initializePromiseKey = requestKey;
  void request.then(
    () => {
      if (initializePromise === request) {
        initializePromise = null;
        initializePromiseKey = null;
      }
    },
    () => {
      if (initializePromise === request) {
        initializePromise = null;
        initializePromiseKey = null;
      }
    },
  );
  return request;
}

function normalizeId(id: string) {
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return id;
  }
  const existing = idAliases.get(id);
  if (existing) return existing;
  const generated = crypto.randomUUID();
  idAliases.set(id, generated);
  return generated;
}

function normalizeItems(items: RichGroceryItem[]) {
  const byName = new Map<string, RichGroceryItem>();
  for (const candidate of items) {
    const item = enrichItem({ ...candidate, id: normalizeId(candidate.id) });
    const key = item.name.toLocaleLowerCase();
    const existing = byName.get(key);
    byName.set(key, existing ? { ...existing, ...item, id: existing.id } : item);
  }
  return [...byName.values()];
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function enqueue(operation: () => Promise<GroceryMutationResult>) {
  const result = mutationQueue.then(operation, operation);
  mutationQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function setGroceryItems(next: RichGroceryItem[]): Promise<GroceryMutationResult> {
  const queuedGeneration = identityGeneration;
  // `next` is a whole list built from what the caller could see. Before the
  // list has loaded, or after the load failed, that is nothing, and saving it
  // would replace a saved list the user has not seen yet.
  if (snapshot.persistence.mode === "unknown") {
    return Promise.resolve({ ok: false, error: "Your grocery list has not loaded, so nothing was saved." });
  }
  return enqueue(async () => {
    if (queuedGeneration !== identityGeneration) {
      return { ok: false, error: "The active account changed before the grocery list was saved." };
    }
    if (!(await initializeGroceryList())) {
      return { ok: false, error: snapshot.persistence.error || "Grocery list did not initialize." };
    }
    if (queuedGeneration !== identityGeneration) {
      return { ok: false, error: "The active account changed before the grocery list was saved." };
    }
    const operationGeneration = queuedGeneration;
    const operationUserId = snapshot.persistence.userId;
    const before = snapshot.items;
    const normalized = normalizeItems(next);
    setSnapshot(normalized, { status: "saving", error: null });

    if (snapshot.persistence.mode === "preview") {
      writeCache(previewCacheKey(), normalized);
      setSnapshot(normalized, { status: "saved", error: null });
      return { ok: true, value: normalized };
    }
    if (snapshot.persistence.mode !== "authenticated" || !snapshot.persistence.userId) {
      const message = "Authentication state is unknown; grocery list was not persisted.";
      setSnapshot(before, { status: "error", error: message });
      return { ok: false, error: message };
    }

    try {
      const body = await readResponse(await fetch("/api/grocery-list", {
        method: "PUT",
        headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID(),
      ...(savedRevision ? { "x-fuelwell-revision": savedRevision } : {}), [EXPECTED_OWNER_HEADER]: snapshot.persistence.userId ?? "signed-out" },
        body: JSON.stringify({ date, items: normalized }),
      }));
      if (operationGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the grocery list was saved." };
      }
      if (!body.signedIn || body.userId !== operationUserId) {
        throw new Error("Authenticated grocery response did not match the current user.");
      }
      const saved = body.items.map(enrichItem);
      savedRevision = body.revision;
      writeCache(userCacheKey(body.userId), saved);
      setSnapshot(saved, { status: "saved", error: null });
      return { ok: true, value: saved };
    } catch (error) {
      const message = errorText(error);
      if (operationGeneration !== identityGeneration) {
        return { ok: false, error: "The active account changed before the grocery list was saved." };
      }
      setSnapshot(before, { status: "error", error: message });
      return { ok: false, error: message };
    }
  });
}

export function applyCoachGrocery(compact: CoachGroceryItem[]) {
  const byId = new Map(snapshot.items.map((item) => [item.id, item]));
  return setGroceryItems(compact.map((candidate) => {
    const existing = byId.get(candidate.id);
    const normalized = normalizeGroceryInput(
      candidate.name,
      candidate.quantity ?? existing?.quantity ?? existing?.amount,
    );
    const amount = normalized.quantity ?? existing?.amount ?? "1 item";
    return existing
      ? { ...existing, name: normalized.name, amount, quantity: amount, checked: candidate.checked, ...(candidate.have !== undefined ? { have: candidate.have } : {}) }
      : {
          id: candidate.id,
          name: normalized.name,
          amount,
          quantity: amount,
          category: "Other",
          source: "Coach",
          checked: candidate.checked,
          ...(candidate.have ? { have: true } : {}),
        };
  }));
}

export function toCoachGrocery(rich: RichGroceryItem[]): CoachGroceryItem[] {
  return rich.map(({ id, name, checked, quantity, amount, have }) => {
    const normalized = normalizeGroceryInput(name, quantity ?? amount);
    return {
      id,
      name: normalized.name,
      checked,
      quantity: normalized.quantity ?? quantity ?? amount,
      ...(have ? { have: true } : {}),
    };
  });
}

export function useGroceryList() {
  useEffect(() => {
    void initializeGroceryList();
    return observeCalendarDay(() => { void initializeGroceryList(); });
  }, []);
  const current = useSyncExternalStore(subscribe, getGrocerySnapshot, () => serverSnapshot);
  return {
    items: current.items,
    persistence: current.persistence,
    setGroceryItems,
    applyCoachGrocery,
  };
}
