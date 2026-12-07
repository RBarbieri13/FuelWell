"use client";

import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CheckCheck, History, House, ListPlus, RotateCcw, Share, ShoppingBasket, Sun } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { SectionHeader } from "@/components/ui/section-header";
import { Toggle } from "@/components/ui/toggle";
import { useUndoToast } from "@/components/ui/toast";
import { FacetBar, FacetChoices, facetPillClass } from "@/components/patterns/facet-bar";
import { AddItemField } from "@/components/groceries/add-item-field";
import { GroceryDetailPane, GroceryEditSheet, type GroceryPatch } from "@/components/groceries/grocery-editor";
import { GroceryRow } from "@/components/groceries/grocery-row";
import { groceryAmountIn } from "@/components/groceries/grocery-amount";
import { useUnits } from "@/components/settings/use-units";
import { RecipeCheckList } from "@/components/groceries/recipe-check-list";
import { ShareSheet } from "@/components/groceries/share-sheet";
import { PrintPortal } from "@/components/groceries/print-portal";
import { PlanGrocerySheet } from "@/components/meal-plan/plan-grocery-sheet";
import { RECIPES } from "@/lib/recipes-data";
import { todayIsoDate } from "@/lib/fuelwell-data";
import { documentSaveTarget, usePreferences, type StoredDocumentMode } from "@/lib/use-preferences";
import { useMealPlan } from "@/lib/use-meal-plan";
import { groceryAddMessage, groceryItemsFromPlan, planGroceries } from "@/lib/meal-plan-logic";
import {
  addGroceryEntry,
  clearGroceryList,
  markAllGroceriesShopped,
  removeGroceryItem,
  restoreGroceryList,
  setGroceryHave,
} from "@/lib/grocery-actions";
import {
  addSuggestions,
  loadRecentAdds,
  manualItem,
  recentAddsKeyFor,
  saveRecentAdds,
  sectionCountLabel,
  sectionGroups,
  SECTION_ORDER,
  sourceOf,
  tripCounts,
  withRecentAdd,
  type AddSuggestion,
} from "@/lib/grocery-logic";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/preview-session";
import { formatDateTime } from "@/lib/calendar-day";
import {
  assertAuthenticatedResponseOwner,
  createIdentityRequestGate,
  resolveStorageAuthorityMode,
  type GroceryHistoryEntry as GroceryHistoryDocument,
} from "@/lib/authenticated-storage-types";
import { IDENTITY_UNCONFIRMED_NOTICE, subscribeAuthenticatedUserIds } from "@/lib/client-identity";

import { historyModeAfterLoad } from "./history-mode";

import {
  useGroceryList,
  initializeGroceryList,
  setGroceryItems,
  getGrocerySnapshot,
  inferGroceryDetails,
  type GroceryCategory,
  type RichGroceryItem,
} from "@/lib/use-grocery-list";

const HISTORY_KEY = "fuelwell-grocery-history-v2:preview";
type GroceryHistoryEntry = GroceryHistoryDocument<RichGroceryItem>;

function loadGroceryHistory(): GroceryHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GroceryHistoryEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 4) : [];
  } catch {
    return [];
  }
}

/** Where the editor opens: a pane beside the list on wide screens, a sheet otherwise. */
const PANE_QUERY = "(min-width: 64rem)";

/** Wide layout from lg; false where matchMedia is missing, so tests and the first paint get the phone layout. */
function useWideScreen() {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== "function") return () => {};
      const list = window.matchMedia(PANE_QUERY);
      list.addEventListener("change", onChange);
      return () => list.removeEventListener("change", onChange);
    },
    () => typeof window.matchMedia === "function" && window.matchMedia(PANE_QUERY).matches,
    () => false,
  );
}

/** Holds the screen on in the store while Store mode is on; browsers without the API simply ignore it. */
function useWakeLock(enabled: boolean) {
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    if (!enabled) return;
    const wakeLock = (navigator as Navigator & { wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    if (!wakeLock) {
      const frame = requestAnimationFrame(() => setSupported(false));
      return () => cancelAnimationFrame(frame);
    }
    let sentinel: { release: () => Promise<void> } | null = null;
    let active = true;
    const request = () => {
      wakeLock.request("screen").then((lock) => {
        if (active) sentinel = lock;
        else void lock.release();
      }).catch(() => setSupported(false));
    };
    // The lock drops whenever the tab is hidden, so it is taken again on return.
    const onVisible = () => {
      if (document.visibilityState === "visible") request();
    };
    request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release();
    };
  }, [enabled]);
  return supported;
}

export default function GroceryListPage() {
  const preview = usePreviewIdentity();
  // Shared persisted store — the same list Coach reads and mutates (D-gate).
  const { items, persistence } = useGroceryList();
  // Until the list has loaded, `items` is empty because nothing is known yet,
  // not because the list is empty. Every write here sends a whole list built
  // from `items`, so none is offered before then.
  const listLoaded = persistence.mode !== "unknown";
  const listLoadFailed = !listLoaded && persistence.status === "error";
  const { likes } = usePreferences();
  const { units } = useUnits();
  const [history, setHistory] = useState<GroceryHistoryEntry[]>([]);
  const [historyMode, setHistoryMode] = useState<StoredDocumentMode>("loading");
  const [historyLoadAttempt, setHistoryLoadAttempt] = useState(0);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const historyUserIdRef = useRef<string | null>(null);
  const historyIdentityGenerationRef = useRef(0);
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [hideChecked, setHideChecked] = useState(false);
  const [keepAwake, setKeepAwake] = useState(false);
  const wakeLockSupported = useWakeLock(keepAwake);
  const [editing, setEditing] = useState<{ id: string; name: string; where: "sheet" | "pane" } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [paneDismissed, setPaneDismissed] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const recentKey = recentAddsKeyFor(persistence);
  const { days: planDays } = useMealPlan();
  const { showUndo, undoToast } = useUndoToast();
  const wide = useWideScreen();

  useEffect(() => {
    const frame = requestAnimationFrame(() => setRecent(recentKey ? loadRecentAdds(recentKey) : []));
    return () => cancelAnimationFrame(frame);
  }, [recentKey]);

  useEffect(() => {
    let cancelled = false;
    let readController: AbortController | null = null;
    const identityGate = createIdentityRequestGate();
    const authorityMode = resolveStorageAuthorityMode(preview, hasSupabaseConfig());

    if (authorityMode !== "server") {
      const frame = requestAnimationFrame(() => {
        historyIdentityGenerationRef.current += 1;
        historyUserIdRef.current = null;
        setHistory(preview ? loadGroceryHistory() : []);
        setHistoryMode(preview ? "preview" : "signed-out");
        setHistoryError(preview ? null : "Secure grocery history is unavailable. Refresh after the connection is restored.");
      });
      return () => cancelAnimationFrame(frame);
    }

    const supabase = createClient();
    async function syncUser(userId: string | null) {
      const token = identityGate.transition(userId);
      historyIdentityGenerationRef.current += 1;
      readController?.abort();
      readController = new AbortController();
      historyUserIdRef.current = userId;
      setHistory([]);
      setHistoryError(null);
      if (!userId) {
        setHistoryMode("signed-out");
        return;
      }
      setHistoryMode("loading");
      try {
        const response = await fetch("/api/user-state/grocery-history", {
          cache: "no-store",
          signal: readController.signal,
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(body.error ?? "Unable to load grocery history.");
        assertAuthenticatedResponseOwner(body, userId);
        if (!cancelled && identityGate.isCurrent(token)) {
          setHistory(Array.isArray(body.history) ? body.history.slice(0, 4) : []);
          setHistoryMode(historyModeAfterLoad(true));
          setHistoryError(null);
        }
      } catch (loadError) {
        if (
          !cancelled &&
          identityGate.isCurrent(token) &&
          !(loadError instanceof Error && loadError.name === "AbortError")
        ) {
          setHistoryMode(historyModeAfterLoad(false));
          setHistoryError(loadError instanceof Error ? loadError.message : "Unable to load grocery history.");
        }
      }
    }

    const unsubscribe = subscribeAuthenticatedUserIds(
      supabase as unknown as Parameters<typeof subscribeAuthenticatedUserIds>[0],
      (userId) => { void syncUser(userId); },
      () => {
        if (cancelled) return;
        setHistoryMode(historyModeAfterLoad(false));
        setHistoryError(`${IDENTITY_UNCONFIRMED_NOTICE}, so your past lists were not loaded.`);
      },
    );
    return () => {
      cancelled = true;
      identityGate.transition(null);
      historyIdentityGenerationRef.current += 1;
      readController?.abort();
      unsubscribe();
    };
  }, [preview, historyLoadAttempt]);

  const counts = tripCounts(items);
  const recipeOptions = useMemo(() => {
    const tally = new Map<string, number>();
    items.forEach((item) => {
      const source = sourceOf(item);
      tally.set(source, (tally.get(source) ?? 0) + 1);
    });
    const likedRecipeTitles = new Set(
      RECIPES.filter((recipe) => likes.includes(recipe.id)).map((recipe) => recipe.title)
    );
    return Array.from(tally.entries())
      .map(([source, count]) => ({
        source,
        count,
        liked: likedRecipeTitles.has(source),
        manual: /added manually|backup sides|coach/i.test(source),
      }))
      .sort((a, b) => Number(b.liked) - Number(a.liked) || Number(a.manual) - Number(b.manual) || a.source.localeCompare(b.source));
  }, [items, likes]);
  // Exact-title matches only — fuzzy links to the wrong recipe are worse
  // than no link (audit G6).
  const recipeHrefBySource = useMemo(() => {
    const map = new Map<string, string>();
    const byTitle = new Map<string, string>();
    for (const recipe of RECIPES) {
      const key = recipe.title.toLowerCase();
      if (!byTitle.has(key)) byTitle.set(key, recipe.id);
    }
    items.forEach((item) => {
      if (!item.source) return;
      const id = byTitle.get(item.source.toLowerCase());
      if (id) map.set(item.source, `/app/recipes?recipe=${id}`);
    });
    return map;
  }, [items]);
  const groceryNames = useMemo(() => items.map((item) => item.name), [items]);
  const planFrom = todayIsoDate();
  const plan = useMemo(() => planGroceries(planDays, groceryNames, planFrom), [planDays, groceryNames, planFrom]);

  const filteredItems = items.filter(
    (item) =>
      (!hideChecked || !item.checked) &&
      (selectedSources.length === 0 || selectedSources.includes(sourceOf(item))) &&
      (selectedSections.length === 0 || selectedSections.includes(item.category)),
  );
  const groups = sectionGroups(filteredItems);
  const allGroups = sectionGroups(items);
  // The store swaps placeholder ids for UUIDs on the first save, so the open
  // item is found again by name when its id has changed under it.
  const editingItem = editing
    ? items.find((item) => item.id === editing.id) ??
      items.find((item) => item.name.toLocaleLowerCase() === editing.name.toLocaleLowerCase())
    : undefined;
  const filtersOn = selectedSources.length + selectedSections.length > 0 || hideChecked;
  // From 1024px the pane opens on the first item to buy, as the mock shows (PLN-10).
  const paneItem = !wide
    ? undefined
    : editing?.where === "pane"
      ? editingItem
      : !editing && !paneDismissed
        ? groups[0]?.open[0]
        : undefined;

  async function persistHistory(next: GroceryHistoryEntry[]): Promise<boolean> {
    const previous = history;
    const generation = historyIdentityGenerationRef.current;
    const saveTarget = documentSaveTarget(historyMode);
    if (historyMode === "failed" || historyMode === "loading") {
      setHistoryError("Your past lists have not loaded, so this list was not cleared.");
      return false;
    }
    setHistory(next);
    setHistoryError(null);
    if (saveTarget === "browser") {
      try {
        window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // Preview archive remains in memory if browser storage is blocked.
      }
      return true;
    }
    if (saveTarget !== "server") {
      setHistory(previous);
      setHistoryError("Sign in again before changing grocery history.");
      return false;
    }
    const expectedUserId = historyUserIdRef.current;
    if (!expectedUserId) {
      setHistory(previous);
      setHistoryError("Sign in again before changing grocery history.");
      return false;
    }
    try {
      const response = await fetch("/api/user-state/grocery-history", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ history: next, expectedUserId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error ?? "Unable to save grocery history.");
      assertAuthenticatedResponseOwner(body, expectedUserId);
      if (
        historyUserIdRef.current !== expectedUserId ||
        historyIdentityGenerationRef.current !== generation
      ) return false;
      setHistory(Array.isArray(body.history) ? body.history.slice(0, 4) : next);
      return true;
    } catch (saveError) {
      if (
        historyUserIdRef.current !== expectedUserId ||
        historyIdentityGenerationRef.current !== generation
      ) return false;
      setHistory(previous);
      setHistoryError(
        `${saveError instanceof Error ? saveError.message : "Unable to save grocery history."} The archive was rolled back; try again.`,
      );
      return false;
    }
  }

  async function save(next: RichGroceryItem[]) {
    const result = await setGroceryItems(next);
    if (!result.ok) setNote(`Groceries were not saved: ${result.error}`);
    else setNote(null);
    return result.ok;
  }

  function patchItem(itemId: string, patch: Partial<RichGroceryItem>) {
    void save(
      getGrocerySnapshot().items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    );
  }

  function editItem(itemId: string, patch: GroceryPatch) {
    if (patch.name) setEditing((current) => (current ? { ...current, id: itemId, name: patch.name! } : current));
    void save(
      getGrocerySnapshot().items.map((item) => {
        if (item.id !== itemId) return item;
        const next = { ...item, ...patch };
        const inferred = inferGroceryDetails(next.name, next.amount, next.category);
        return {
          ...next,
          servingSize: patch.servingSize ?? item.servingSize ?? inferred.servingSize,
          classification: inferred.classification,
          vitaminBenefit: inferred.vitaminBenefit,
          quantity: inferred.quantity,
        };
      }),
    );
  }

  // Direct taps are undone from the toast, not confirmed first (DECISIONS call 5);
  // the toast appears only after the save succeeded (lead decision F).
  const writeDeps = { items: () => getGrocerySnapshot().items, save, showUndo };

  function removeItem(itemId: string) {
    setEditing(null);
    void removeGroceryItem(writeDeps, itemId);
  }

  function setHave(itemId: string, have: boolean) {
    void setGroceryHave(writeDeps, itemId, have);
  }

  function addEntry({ name, amount, pick }: { name: string; amount: string; pick?: AddSuggestion }) {
    const base = manualItem(name, amount);
    const item: RichGroceryItem = pick
      ? {
          ...base,
          category: pick.category,
          source: pick.kind === "planned" ? pick.source : base.source,
          ...inferGroceryDetails(base.name, base.amount, pick.category),
        }
      : base;
    const track = !pick || pick.kind === "past";
    void addGroceryEntry(
      {
        ...writeDeps,
        recordRecent: track && recentKey
          ? (added) => {
              const next = withRecentAdd(recent, added);
              setRecent(next);
              saveRecentAdds(recentKey, next);
            }
          : undefined,
      },
      item,
    );
  }

  function markAllShopped() {
    void markAllGroceriesShopped(writeDeps);
  }

  async function clearList() {
    const previousHistory = history;
    const cleared = await clearGroceryList({
      ...writeDeps,
      makeEntry: (before): GroceryHistoryEntry => ({
        id: `list-${Date.now().toString(36)}`,
        savedAt: new Date().toISOString(),
        itemCount: before.length,
        checkedCount: before.filter((item) => item.checked).length,
        items: before,
      }),
      archive: (entry) => persistHistory([entry, ...previousHistory].slice(0, 4)),
      unarchive: () => persistHistory(previousHistory),
    });
    if (cleared) setEditing(null);
  }

  function restoreList(entry: GroceryHistoryEntry) {
    void restoreGroceryList(writeDeps, entry);
  }

  async function addPlanToGroceries(keys: string[]) {
    const chosen = plan.additions.filter((item) => keys.includes(item.key));
    const additions = groceryItemsFromPlan(chosen);
    const before = getGrocerySnapshot().items;
    if (!(await save([...additions, ...before]))) return false;
    const addedNames = new Set(additions.map((item) => item.name.toLocaleLowerCase()));
    const beforeNames = new Set(before.map((item) => item.name.toLocaleLowerCase()));
    showUndo(groceryAddMessage(additions.length, plan.alreadyOnList), () => {
      void save(
        getGrocerySnapshot().items.filter((item) => {
          const name = item.name.toLocaleLowerCase();
          return beforeNames.has(name) || !addedNames.has(name);
        }),
      );
    });
    return true;
  }

  function openEditor(item: RichGroceryItem) {
    setEditing((current) => (current?.id === item.id ? null : { id: item.id, name: item.name, where: wide ? "pane" : "sheet" }));
  }

  function clearFilters() {
    setSelectedSources([]);
    setSelectedSections([]);
    setHideChecked(false);
  }

  const statusHeading = listLoadFailed
    ? "Your grocery list did not load."
    : !listLoaded
    ? "Loading your grocery list…"
    : counts.left === 0
      ? "All shopped for this trip."
      : `${counts.left} ${counts.left === 1 ? "item" : "items"} left of ${counts.trip}`;
  const listEmpty = listLoaded && items.length === 0;
  const lastList = history[0];

  const pastLists = (
    <Card id="past-lists" padding="none" className="min-w-0 scroll-mt-24 p-4">
      <SectionHeader
        as="h2"
        title="Past lists"
        action={
          history.length > 0 ? (
            <Badge variant="neutral" size="sm">
              {history.length} saved
            </Badge>
          ) : undefined
        }
      />
      <div className="mt-3 space-y-2">
        {historyError && (
          <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm leading-normal text-rose-700">
            {historyError}
          </p>
        )}
        {historyMode === "failed" ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setHistoryLoadAttempt((attempt) => attempt + 1)}
          >
            <RotateCcw className="size-3.5 shrink-0" strokeWidth={2.4} />
            Try again
          </Button>
        ) : history.length === 0 ? (
          <p className="rounded-inner bg-page px-3.5 py-3 text-sm leading-normal text-ink-muted">
            {historyMode === "loading"
              ? "Loading your saved grocery history…"
              : "Cleared lists will appear here so you can review or restore what you bought before."}
          </p>
        ) : (
          <ul className="divide-y divide-hairline-soft">
            {history.map((entry) => {
              const shoppedPercent = entry.itemCount
                ? Math.round((entry.checkedCount / entry.itemCount) * 100)
                : 0;
              return (
                <li
                  key={entry.id}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-ink">
                      {entry.itemCount} items · {entry.checkedCount} shopped
                    </span>
                    <span className="mt-0.5 block text-[13px] text-ink-muted">
                      {formatDateTime(entry.savedAt)}
                    </span>
                    <ProgressMeter
                      className="mt-2 max-w-52"
                      size="sm"
                      value={entry.checkedCount}
                      target={Math.max(entry.itemCount, 1)}
                      color="var(--color-primary-500)"
                      label={`${shoppedPercent} percent of that list was shopped`}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="shrink-0"
                    disabled={!listLoaded}
                    onClick={() => restoreList(entry)}
                    aria-label={`Restore list of ${entry.itemCount} items`}
                  >
                    <RotateCcw className="size-3.5 shrink-0" strokeWidth={2.4} />
                    Restore
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );

  // Mounted once: in the trip card on phones, in the header from lg (PLN-10).
  const bulkActions = (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={markAllShopped}
        disabled={!listLoaded || counts.left === 0}
        className="min-w-0 whitespace-nowrap px-3 max-[359px]:text-[13px] lg:px-4"
      >
        <CheckCheck aria-hidden="true" className="hidden size-4 shrink-0 min-[400px]:block" strokeWidth={2.4} />
        Mark all shopped
      </Button>
      <Button
        type="button"
        variant="secondary"
        onClick={() => { void clearList(); }}
        disabled={!listLoaded || items.length === 0}
        className="min-w-0 whitespace-nowrap px-3 text-accent-700 hover:bg-accent-50 max-[359px]:text-[13px] lg:px-4"
      >
        <History aria-hidden="true" className="hidden size-4 shrink-0 min-[400px]:block" strokeWidth={2.4} />
        Clear list
      </Button>
    </>
  );
  const deskBulk = wide && listLoaded && items.length > 0;

  const tripCard = (
    <Card padding="none" className="min-w-0 p-[18px]">
      <div className="flex min-w-0 items-start justify-between gap-3">
        <h2 className="min-w-0 break-words font-sans text-[15px] leading-snug font-semibold text-ink-muted">
          {listLoaded && counts.left > 0 ? (
            <>
              <span className="type-hero-figure mr-1.5 text-[34px] text-ink">{counts.left}</span>
              {counts.left === 1 ? "item" : "items"} left of {counts.trip}
            </>
          ) : (
            <span className="text-ink">{statusHeading}</span>
          )}
        </h2>
        <div className="flex shrink-0 items-center gap-2.5 pt-1">
          <span id="store-mode-label" className="text-sm font-bold text-primary-800">Store mode</span>
          <Toggle
            aria-labelledby="store-mode-label"
            aria-describedby="store-mode-hint"
            checked={keepAwake}
            onCheckedChange={setKeepAwake}
          />
        </div>
      </div>
      <p id="store-mode-hint" className="sr-only">Keeps the screen awake while you shop.</p>
      {keepAwake && !wakeLockSupported && (
        <p className="mt-2 text-[13px] text-ink-muted">This browser cannot keep the screen awake.</p>
      )}

      {listLoadFailed && (
        <div role="alert" className="mt-3 rounded-inner border border-rose-100 bg-rose-50 p-3.5">
          <p className="text-sm leading-normal text-rose-700">
            {persistence.error ?? "Grocery list request failed."} Nothing was changed. Adding
            and editing are paused so your saved list is not overwritten.
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="mt-3"
            onClick={() => { void initializeGroceryList(); }}
          >
            <RotateCcw className="size-3.5 shrink-0" strokeWidth={2.4} />
            Try again
          </Button>
        </div>
      )}

      {allGroups.length > 0 && (
        <>
          <div
            className="mt-3 flex gap-1.5"
            role="img"
            aria-label={`${counts.bought} of ${counts.trip} items in the cart`}
          >
            {allGroups.filter((group) => group.count.trip > 0).map((group) => (
              <span
                key={group.category}
                className="h-2 overflow-hidden rounded-full bg-track"
                style={{ flexGrow: group.count.trip, flexBasis: 0 }}
              >
                <span
                  className="block h-full rounded-full bg-primary-500"
                  style={{ width: `${(group.count.bought / group.count.trip) * 100}%` }}
                />
              </span>
            ))}
          </div>
          <p className="mt-2.5 text-[13px] leading-relaxed text-ink-muted">
            {allGroups
              .filter((group) => group.count.trip > 0)
              .map((group) => `${group.category} ${group.count.bought}/${group.count.trip}`)
              .join(" · ")}
            {counts.have > 0 && ` · ${counts.have} at home`}
          </p>
        </>
      )}

      <div className="mt-4 grid min-w-0 grid-cols-2 gap-2">{bulkActions}</div>
    </Card>
  );

  const emptyBlock = (
    <section
      aria-labelledby="empty-list-heading"
      className="flex flex-col items-center rounded-card border-[1.5px] border-dashed border-mint-line bg-mint-block px-5 py-7 text-center"
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-surface text-primary-700">
        <ShoppingBasket aria-hidden="true" className="size-5" strokeWidth={2.2} />
      </span>
      <h2 id="empty-list-heading" className="mt-3 font-heading text-[22px] text-ink">
        Your list is empty
      </h2>
      <p className="mt-1.5 text-[15px] text-ink-muted">
        {plan.additions.length > 0
          ? `Your meal plan has ${plan.additions.length} ${plan.additions.length === 1 ? "item" : "items"} from today ready to add.`
          : "Add an item below, or plan meals to fill the list."}
      </p>
      <div className="mt-4 flex w-full max-w-xs flex-col items-center gap-2.5">
        {plan.additions.length > 0 && (
          <Button size="lg" className="w-full" onClick={() => setPlanOpen(true)}>
            <ListPlus aria-hidden="true" className="size-4" strokeWidth={2.4} />
            Add from meal plan
          </Button>
        )}
        {lastList && (
          <Button variant="secondary" size="lg" className="w-full" onClick={() => restoreList(lastList)}>
            <RotateCcw aria-hidden="true" className="size-4" strokeWidth={2.4} />
            Restore last list · {lastList.itemCount} items
          </Button>
        )}
      </div>
    </section>
  );

  return (
    <div className="min-w-0 px-4 pt-2 pb-8 md:px-9 md:pt-8">
      <header className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="type-display text-ink">Groceries</h1>
          <p className="mt-1 hidden text-[15px] text-ink-muted lg:block">
            {listLoaded && items.length > 0
              ? `${counts.left} ${counts.left === 1 ? "item" : "items"} left of ${counts.trip} for ${planDays.length} planned ${planDays.length === 1 ? "day" : "days"}.`
              : "Grouped by aisle. Check off as you go."}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2 pt-1">
          {listLoaded && items.length > 0 && (
            <Button variant="secondary" onClick={() => setShareOpen(true)} aria-label="Share" className="px-4 max-md:w-11 max-md:px-0">
              <Share aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
              <span aria-hidden="true" className="max-md:hidden">Share</span>
            </Button>
          )}
          <a
            href="#past-lists"
            aria-label="Past lists"
            className="fw-press inline-flex h-11 items-center gap-2 rounded-full bg-surface px-4 text-[15px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50 max-[359px]:w-11 max-[359px]:justify-center max-[359px]:px-0"
          >
            <History aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.2} />
            <span aria-hidden="true" className="max-[359px]:hidden">Past lists</span>
          </a>
          {deskBulk && bulkActions}
        </div>
      </header>

      <div className="mt-4 grid min-w-0 gap-4 md:mt-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-x-8">
        <div className="min-w-0 space-y-4">
          {listEmpty ? emptyBlock : deskBulk ? null : tripCard}

          {note && (
            <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm leading-normal text-rose-700">
              {note}
            </p>
          )}

          <section className="relative z-20 min-w-0" aria-label="Add an item">
            {!listLoaded ? (
              <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center text-sm leading-normal text-ink-muted">
                {listLoadFailed
                  ? "You can add items once your grocery list has loaded."
                  : "Loading your grocery list…"}
              </p>
            ) : (
              <AddItemField
                recent={recent.filter((name) => !groceryNames.some((existing) => existing.toLocaleLowerCase() === name.toLocaleLowerCase())).slice(0, 3)}
                suggest={(query) => addSuggestions(query, plan.additions, history, items)}
                onAdd={addEntry}
              />
            )}
          </section>

          {listLoaded && items.length > 0 && (
            <FacetBar
              facets={[
                {
                  id: "recipe",
                  label: "Recipe",
                  eyebrow: "Filter",
                  title: "Shop for a recipe",
                  count: selectedSources.length,
                  onClear: () => setSelectedSources([]),
                  content: (
                    <RecipeCheckList options={recipeOptions} selected={selectedSources} onChange={setSelectedSources} />
                  ),
                },
                {
                  id: "section",
                  label: "Section",
                  eyebrow: "Filter",
                  title: "Store section",
                  count: selectedSections.length,
                  onClear: () => setSelectedSections([]),
                  content: (
                    <FacetChoices
                      label="Store section"
                      mode="multi"
                      selected={selectedSections}
                      onChange={setSelectedSections}
                      choices={SECTION_ORDER.map((section: GroceryCategory) => ({
                        value: section,
                        label: section,
                        count: items.filter((item) => item.category === section).length,
                      })).filter((choice) => choice.count > 0)}
                    />
                  ),
                },
              ]}
              trailing={
                <>
                  <button type="button" aria-pressed={hideChecked} onClick={() => setHideChecked((value) => !value)} className={facetPillClass(hideChecked)}>
                    Hide checked
                  </button>
                  {wide && (
                    <button
                      type="button"
                      aria-pressed={keepAwake}
                      onClick={() => setKeepAwake((value) => !value)}
                      className={facetPillClass(keepAwake)}
                    >
                      <Sun aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
                      Keep screen awake
                    </button>
                  )}
                </>
              }
              resultCount={filteredItems.length}
              resultNoun={{ one: `of ${items.length} items`, other: `of ${items.length} items` }}
              resultSuffix={selectedSources.length === 1 ? <span className="text-ink"> for {selectedSources[0]}</span> : undefined}
              wrap
              onClearAll={filtersOn ? clearFilters : undefined}
            />
          )}
          {wide && keepAwake && !wakeLockSupported && (
            <p className="text-[13px] text-ink-muted">This browser cannot keep the screen awake.</p>
          )}

          {listLoaded && items.length > 0 && (
            <section
              className="min-w-0 space-y-4 lg:space-y-0 lg:overflow-hidden lg:rounded-card lg:border lg:border-hairline lg:bg-surface lg:shadow-e1"
              aria-label="Grocery list"
              data-testid="mobile-grocery-list"
            >
              {groups.map((group) => (
                <section
                  key={group.category}
                  className="min-w-0 lg:border-t lg:border-hairline-soft lg:first:border-t-0"
                  aria-labelledby={`aisle-${group.category}`}
                >
                  <header className="flex min-w-0 items-center justify-between gap-2 px-1 pb-2 lg:px-5 lg:pt-4 lg:pb-1">
                    <h3 id={`aisle-${group.category}`} className="type-eyebrow min-w-0 truncate text-primary-700">
                      {group.category}
                    </h3>
                    <span className="shrink-0 text-[13px] font-semibold text-ink-muted">{sectionCountLabel(group.count)}</span>
                  </header>
                  <ul className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e1 lg:rounded-none lg:border-0 lg:shadow-none">
                    {[...group.open, ...group.home].map((item) => (
                      <GroceryRow
                        key={item.id}
                        item={item}
                        selected={paneItem?.id === item.id}
                        onCheck={(checked) => patchItem(item.id, { checked })}
                        onHave={(have) => setHave(item.id, have)}
                        onOpen={() => openEditor(item)}
                      />
                    ))}
                    {group.cart.length > 0 && (
                      <li className="flex min-h-10 items-center gap-2 bg-page px-5 text-[13px] font-bold text-ink-muted" aria-hidden="true">
                        <CheckCheck className="size-3.5" strokeWidth={2.4} />
                        In the cart
                      </li>
                    )}
                    {group.cart.map((item) => (
                      <GroceryRow
                        key={item.id}
                        item={item}
                        selected={paneItem?.id === item.id}
                        onCheck={(checked) => patchItem(item.id, { checked })}
                        onHave={(have) => setHave(item.id, have)}
                        onOpen={() => openEditor(item)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
              {groups.length === 0 && (
                <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center text-sm leading-normal text-ink-muted">
                  No items match these filters.
                </p>
              )}
              <p className="flex items-start gap-2 px-1 text-[13px] leading-relaxed text-ink-muted lg:border-t lg:border-hairline-soft lg:px-5 lg:py-3.5">
                <House aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" strokeWidth={2.2} />
                Tap the box when it goes in the cart. Tap Have it when it is already in your kitchen.
              </p>
            </section>
          )}
        </div>

        <aside className="min-w-0 space-y-4 lg:sticky lg:top-6">
          {paneItem && (
            <GroceryDetailPane
              item={paneItem}
              recipeHref={recipeHrefBySource.get(paneItem.source)}
              onChange={(patch) => editItem(paneItem.id, patch)}
              onRemove={() => removeItem(paneItem.id)}
              onClose={() => {
                setEditing(null);
                setPaneDismissed(true);
              }}
            />
          )}
          {pastLists}
        </aside>
      </div>

      {editingItem && editing?.where === "sheet" && (
        <GroceryEditSheet
          item={editingItem}
          recipeHref={recipeHrefBySource.get(editingItem.source)}
          onChange={(patch) => editItem(editingItem.id, patch)}
          onRemove={() => removeItem(editingItem.id)}
          onClose={() => setEditing(null)}
        />
      )}
      {shareOpen && <ShareSheet items={items} onClose={() => setShareOpen(false)} />}
      {planOpen && <PlanGrocerySheet plan={plan} onOpenChange={setPlanOpen} onAdd={addPlanToGroceries} />}
      {undoToast}
      {listLoaded && items.length > 0 && (
        <PrintPortal>
          <h1 className="text-2xl font-bold">Groceries</h1>
          <p className="mt-1 text-sm">
            {counts.left} items left of {counts.trip}
          </p>
          {allGroups.map((group) => (
            <section key={group.category} className="mt-4 break-inside-avoid">
              <h2 className="text-sm font-bold tracking-wide uppercase">{group.category}</h2>
              <ul className="mt-1 text-sm">
                {[...group.open, ...group.home, ...group.cart].map((item) => (
                  <li key={item.id} className="flex gap-2 border-b border-gray-300 py-1">
                    <span aria-hidden="true">{item.checked ? "\u2611" : "\u2610"}</span>
                    <span className={item.checked ? "line-through" : undefined}>
                      {item.name}, {groceryAmountIn(item.amount, units)}
                      {item.have && !item.checked ? " (at home)" : ""}
                      <span className="text-gray-600"> · {item.source}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </PrintPortal>
      )}
    </div>
  );
}
