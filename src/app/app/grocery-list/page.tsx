"use client";

import { usePreviewIdentity } from "@/components/auth/preview-identity";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { SectionHeader } from "@/components/ui/section-header";
import { cn } from "@/lib/utils/cn";
import Link from "next/link";
import {
  Check,
  CheckCheck,
  ChevronDown,
  History,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBasket,
  Trash2,
} from "lucide-react";
import { RECIPES } from "@/lib/recipes-data";
import { documentSaveTarget, usePreferences, type StoredDocumentMode } from "@/lib/use-preferences";
import { useMealPlan } from "@/lib/use-meal-plan";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/preview-session";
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
  inferGroceryDetails,
  inferGroceryCategory,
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

/** Aisle order — roughly how a store is walked, so the list reads as a route. */
const CATEGORY_ORDER: GroceryCategory[] = [
  "Protein",
  "Produce",
  "Dairy",
  "Pantry",
  "Frozen",
  "Other",
];

const CATEGORY_OPTIONS: GroceryCategory[] = [
  "Protein",
  "Produce",
  "Pantry",
  "Dairy",
  "Frozen",
  "Other",
];

/** Groups the visible rows by aisle, dropping categories with nothing in them. */
function groupByCategory(rows: RichGroceryItem[]) {
  return CATEGORY_ORDER.map((category) => {
    const groupItems = rows.filter((item) => item.category === category);
    return {
      category,
      items: groupItems,
      checked: groupItems.filter((item) => item.checked).length,
    };
  }).filter((group) => group.items.length > 0);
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
  const [newItemName, setNewItemName] = useState("");
  const [newItemAmount, setNewItemAmount] = useState("");
  const [history, setHistory] = useState<GroceryHistoryEntry[]>([]);
  const [historyMode, setHistoryMode] = useState<StoredDocumentMode>("loading");
  const [historyLoadAttempt, setHistoryLoadAttempt] = useState(0);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const historyUserIdRef = useRef<string | null>(null);
  const historyIdentityGenerationRef = useRef(0);
  const [selectedSources, setSelectedSources] = useState<string[]>([]);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [storeMode, setStoreMode] = useState({
    hideChecked: false,
    keepAwake: false,
  });
  // Bulk actions ask before firing (audit G1/G3/G5); one pending action at a time.
  const [confirmAction, setConfirmAction] = useState<
    | { type: "clear" }
    | { type: "markAll" }
    | { type: "restore"; entry: GroceryHistoryEntry }
    | null
  >(null);
  const { days: planDays } = useMealPlan();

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

  const checkedCount = items.filter((item) => item.checked).length;
  const remainingCount = items.length - checkedCount;
  const recipeOptions = useMemo(() => {
    const counts = new Map<string, number>();
    items.forEach((item) => {
      const source = item.source || "Added manually";
      counts.set(source, (counts.get(source) ?? 0) + 1);
    });
    const likedRecipeTitles = new Set(
      RECIPES.filter((recipe) => likes.includes(recipe.id)).map((recipe) => recipe.title)
    );

    return Array.from(counts.entries())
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
  const visibleItems = storeMode.hideChecked
    ? items.filter((item) => !item.checked)
    : items;
  const filteredItems =
    selectedSources.length === 0
      ? visibleItems
      : visibleItems.filter((item) => selectedSources.includes(item.source || "Added manually"));
  const groupedItems = groupByCategory(filteredItems);
  // The hero summarises the whole list, so its aisle chips must not inherit
  // the store-mode / recipe-filter view the rows below are showing.
  const allGroups = groupByCategory(items);
  const checkedPercent = items.length
    ? Math.round((checkedCount / items.length) * 100)
    : 0;

  function inferCategory(name: string): GroceryCategory {
    return inferGroceryCategory(name);
  }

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

  function toggleItem(itemId: string) {
    setGroceryItems(
      items.map((item) =>
        item.id === itemId ? { ...item, checked: !item.checked } : item
      )
    );
  }

  function removeItem(itemId: string) {
    setGroceryItems(items.filter((item) => item.id !== itemId));
  }

  function updateItem(itemId: string, patch: Partial<RichGroceryItem>) {
    setGroceryItems(
      items.map((item) => {
        if (item.id !== itemId) return item;
        const next = { ...item, ...patch };
        const inferred = inferGroceryDetails(next.name, next.amount, next.category);
        return {
          ...next,
          servingSize: patch.servingSize ?? inferred.servingSize,
          classification: inferred.classification,
          vitaminBenefit: inferred.vitaminBenefit,
          quantity: inferred.quantity,
        };
      })
    );
  }

  function adjustAmount(item: RichGroceryItem, delta: number) {
    const match = item.amount.match(/^(\d+(?:\.\d+)?)(.*)$/);
    const current = match ? Number(match[1]) : 1;
    const unit = match?.[2]?.trim() || "item";
    const nextAmount = `${Math.max(0, current + delta)} ${unit}`.trim();
    updateItem(item.id, { amount: nextAmount });
  }

  function toggleSource(source: string) {
    setSelectedSources((current) =>
      current.includes(source) ? current.filter((item) => item !== source) : [...current, source]
    );
  }

  function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = newItemName.trim();
    if (!trimmedName) return;
    const category = inferCategory(trimmedName);
    const amount = newItemAmount.trim() || "1 item";

    setGroceryItems([
      {
        id: `custom-${Date.now().toString(36)}`,
        name: trimmedName,
        amount,
        category,
        source: "Added manually",
        checked: false,
        ...inferGroceryDetails(trimmedName, amount, category),
      },
      ...items,
    ]);
    setNewItemName("");
    setNewItemAmount("");
  }

  async function clearAndArchiveList() {
    if (items.length === 0) return false;
    const entry: GroceryHistoryEntry = {
      id: `list-${Date.now().toString(36)}`,
      savedAt: new Date().toISOString(),
      itemCount: items.length,
      checkedCount,
      items,
    };
    const archived = await persistHistory([entry, ...history].slice(0, 4));
    if (!archived) return false;
    setGroceryItems([]);
    return true;
  }

  function restoreList(entry: GroceryHistoryEntry) {
    setGroceryItems(entry.items);
  }

  function requestRestore(entry: GroceryHistoryEntry) {
    // Restoring over a non-empty list replaces it — that needs a confirm.
    if (items.length === 0) {
      restoreList(entry);
      return;
    }
    setConfirmAction({ type: "restore", entry });
  }

  async function runConfirmedAction() {
    if (!confirmAction) return;
    if (confirmAction.type === "clear") {
      const cleared = await clearAndArchiveList();
      if (!cleared) return;
    }
    if (confirmAction.type === "markAll") {
      setGroceryItems(items.map((item) => ({ ...item, checked: true })));
    }
    if (confirmAction.type === "restore") restoreList(confirmAction.entry);
    setConfirmAction(null);
  }

  const confirmCopy =
    confirmAction?.type === "clear"
      ? {
          title: `Clear all ${items.length} items?`,
          detail: "The list is saved to Past lists below, so you can restore it any time.",
          cta: "Yes, clear list",
          destructive: true,
        }
      : confirmAction?.type === "markAll"
        ? {
            title: `Mark all ${remainingCount} remaining items as shopped?`,
            detail: "You can uncheck individual items afterwards.",
            cta: "Mark all shopped",
            destructive: false,
          }
        : confirmAction?.type === "restore"
          ? {
              title: `Restore this past list (${confirmAction.entry.itemCount} items)?`,
              detail: `It replaces the ${items.length} items currently on your list.`,
              cta: "Restore list",
              destructive: false,
            }
          : null;

  const statusHeading = listLoadFailed
    ? "Your grocery list did not load."
    : !listLoaded
    ? "Loading your grocery list…"
    : items.length === 0
    ? "List cleared."
    : remainingCount === 0
      ? "All shopped for this week."
      : `${remainingCount} items left for ${planDays.length} planned days`;

  const fieldClass =
    "min-h-11 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink outline-none ring-1 ring-inset ring-hairline-strong transition placeholder:text-ink-subtle focus:ring-2 focus:ring-primary-500";
  const stepperClass =
    "fw-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50";
  const removeClass =
    "fw-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-accent-50 hover:text-accent-700";

  function checkbox(item: RichGroceryItem) {
    return (
      <button
        type="button"
        onClick={() => toggleItem(item.id)}
        aria-label={item.checked ? `Uncheck ${item.name}` : `Check ${item.name}`}
        className="fw-press group flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-6 items-center justify-center rounded-check transition-colors",
            item.checked
              ? "bg-primary-700 text-white"
              : "bg-surface ring-[1.5px] ring-inset ring-ink-subtle group-hover:ring-primary-700"
          )}
        >
          {item.checked && <Check className="size-[13px]" strokeWidth={3} />}
        </span>
      </button>
    );
  }

  // Rendered next to the control that asked, so the question is on screen
  // where the tap happened (summary buttons vs. a past list's Restore).
  const confirmPanel = confirmAction && confirmCopy && (
    <div
      role="alertdialog"
      aria-label={confirmCopy.title}
      className={cn(
        "min-w-0 rounded-inner border p-3.5",
        confirmCopy.destructive
          ? "border-accent-200 bg-accent-50"
          : "border-mint-line bg-mint-block"
      )}
    >
      <p className="text-[15px] font-semibold leading-snug text-ink">{confirmCopy.title}</p>
      <p className="mt-1 text-sm leading-normal text-ink-muted">{confirmCopy.detail}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          className={confirmCopy.destructive ? "bg-accent-700 text-white hover:bg-accent-700/90 active:bg-accent-700" : undefined}
          onClick={runConfirmedAction}
        >
          {confirmCopy.cta}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setConfirmAction(null)}>
          Cancel
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-w-0 px-4 pt-2 md:px-9 md:pt-8">
      <PageHeader
        title="Groceries"
        description="Grouped by aisle. Check off as you go."
      />

      <div className="mt-4 grid min-w-0 gap-4 md:mt-6 md:grid-cols-[minmax(0,1fr)_352px] md:items-start md:gap-x-10 md:gap-y-6">
        <div className="min-w-0 space-y-4">
          <Card padding="none" className="min-w-0 p-[18px]">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
              <p className="type-hero-figure text-[34px] text-ink">
                {items.length === 0 ? "—" : `${checkedCount}/${items.length}`}
              </p>
              <p className="text-sm text-ink-muted">
                {listLoadFailed ? "not loaded" : !listLoaded ? "loading" : items.length === 0 ? "no items yet" : "checked off"}
                {" · "}
                <span>{checkedPercent}%</span> done
              </p>
            </div>
            <h2 className="mt-2 break-words font-sans text-[15px] font-semibold leading-snug text-ink">
              {statusHeading}
            </h2>
            {listLoadFailed ? (
              <div role="alert" className="mt-3 rounded-inner border border-accent-200 bg-accent-50 p-3.5">
                <p className="text-sm leading-normal text-accent-700">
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
            ) : !listLoaded ? null : items.length === 0 ? (
              <p className="mt-1 text-sm leading-normal text-ink-muted">
                Restore a past list below, or add items manually.
              </p>
            ) : remainingCount === 0 ? (
              <p className="mt-1 text-sm leading-normal text-ink-muted">
                You&apos;re set — check back when new meals are planned.
              </p>
            ) : null}
            <ProgressMeter
              className="mt-3 w-full"
              value={checkedCount}
              target={Math.max(items.length, 1)}
              color="var(--color-primary-500)"
              label={`${checkedCount} of ${items.length} grocery items checked off`}
            />
            {allGroups.length > 0 && (
              <ul className="no-scrollbar -mx-[18px] mt-3 flex gap-1.5 overflow-x-auto px-[18px] md:mx-0 md:flex-wrap md:overflow-visible md:px-0" aria-label="Aisles">
                {allGroups.map((group) => {
                  const done = group.checked === group.items.length;
                  return (
                    <li
                      key={group.category}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold",
                        done ? "bg-mint-block text-primary-800" : "bg-page text-ink-muted"
                      )}
                    >
                      <span>{group.category}</span>
                      <span>
                        {group.checked}/{group.items.length}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-4 grid min-w-0 grid-cols-2 gap-2">
              <Button
                type="button"
                onClick={() => setConfirmAction({ type: "markAll" })}
                disabled={!listLoaded || items.length === 0 || remainingCount === 0}
                className="min-w-0 whitespace-nowrap px-3 max-[359px]:text-[13px]"
              >
                <CheckCheck className="hidden size-3.5 shrink-0 min-[400px]:block" strokeWidth={2.4} />
                Mark all shopped
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setConfirmAction({ type: "clear" })}
                disabled={!listLoaded || items.length === 0}
                className="min-w-0 whitespace-nowrap px-3 text-accent-700 hover:bg-accent-50 max-[359px]:text-[13px]"
              >
                <History className="hidden size-3.5 shrink-0 min-[400px]:block" strokeWidth={2.4} />
                Clear list
              </Button>
            </div>
            {confirmAction?.type !== "restore" && confirmPanel && (
              <div className="mt-3">{confirmPanel}</div>
            )}
          </Card>

          <section className="min-w-0" aria-labelledby="add-item-heading">
            <h3 id="add-item-heading" className="sr-only">Add custom item</h3>
            {!listLoaded ? (
              <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center text-sm leading-normal text-ink-muted">
                {listLoadFailed
                  ? "You can add items once your grocery list has loaded."
                  : "Loading your grocery list…"}
              </p>
            ) : (
            // The pill's focus-within ring marks focus and a mint fill marks which
            // field has it; the global :focus-visible outline would draw square
            // boxes inside the pill.
            <form
              onSubmit={addItem}
              className="flex min-w-0 items-center rounded-full bg-surface py-[5px] pl-[5px] pr-[5px] ring-1 ring-inset ring-hairline-strong focus-within:ring-2 focus-within:ring-primary-500"
            >
              <label htmlFor="item-name" className="sr-only">
                Item
              </label>
              <input
                id="item-name"
                value={newItemName}
                onChange={(event) => setNewItemName(event.target.value)}
                placeholder="Add an item"
                className="h-[38px] min-w-0 flex-1 rounded-full bg-transparent px-[11px] text-base text-ink outline-none transition-colors focus:bg-mint-block focus-visible:outline-none! placeholder:text-ink-subtle"
              />
              <label htmlFor="item-amount" className="sr-only">
                Amount
              </label>
              <span aria-hidden="true" className="mx-0.5 h-6 w-px shrink-0 bg-hairline-strong" />
              <input
                id="item-amount"
                value={newItemAmount}
                onChange={(event) => setNewItemAmount(event.target.value)}
                placeholder="1 pack"
                className="mr-[5px] h-[38px] w-[4.75rem] shrink-0 rounded-full bg-transparent px-3 text-base text-ink outline-none transition-colors focus:bg-mint-block focus-visible:outline-none! placeholder:text-ink-subtle sm:w-28"
              />
              <Button
                type="submit"
                size="sm"
                className="relative h-[38px] min-h-0 shrink-0 px-4 text-[13px] after:absolute after:inset-x-0 after:-inset-y-[3px] after:content-['']"
                disabled={newItemName.trim().length === 0}
                aria-label="Add item"
              >
                <Plus className="size-3.5 shrink-0" strokeWidth={2.4} />
                Add
              </Button>
            </form>
            )}
          </section>

          <section className="min-w-0" aria-labelledby="recipe-filters-heading">
            <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-3 gap-y-1">
              <div className="min-w-0">
                <h3 id="recipe-filters-heading" className="type-eyebrow text-primary-700">
                  Recipe filters
                </h3>
                <p className="mt-1.5 text-xs text-ink-muted">
                  Highlight a recipe source to show only the groceries needed for that meal.
                </p>
              </div>
              {selectedSources.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="px-2"
                  onClick={() => setSelectedSources([])}
                >
                  Show all groceries
                </Button>
              )}
            </div>
            <div className="mt-2.5 sm:hidden">
              <label htmlFor="mobile-recipe-filter" className="sr-only">
                Add a recipe filter
              </label>
              {/* Same drawn chevron as the Recipes meal-type select, not the native arrow. */}
              <div className="relative">
                <select
                  id="mobile-recipe-filter"
                  value=""
                  onChange={(event) => {
                    if (event.target.value) toggleSource(event.target.value);
                  }}
                  className={cn(fieldClass, "appearance-none pr-10 font-semibold")}
                >
                  <option value="">Filter by recipe</option>
                  {recipeOptions.map((option) => (
                    <option key={option.source} value={option.source}>
                      {option.source} ({option.count})
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-primary-700"
                  strokeWidth={2.4}
                />
              </div>
              {selectedSources.length > 0 && (
                <div className="mt-2 flex min-w-0 flex-wrap gap-2" aria-label="Active recipe filters">
                  {selectedSources.map((source) => (
                    <Chip
                      key={source}
                      kind="filter"
                      selected
                      onClick={() => toggleSource(source)}
                      className="max-w-full"
                      aria-label={`Remove ${source} filter`}
                    >
                      <span className="block truncate">{source} ×</span>
                    </Chip>
                  ))}
                </div>
              )}
            </div>
            <div className="no-scrollbar -mx-4 mt-2.5 hidden gap-2 overflow-x-auto px-4 py-1 sm:flex md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
              {recipeOptions.map((option) => {
                const selected = selectedSources.includes(option.source);
                return (
                  <Chip
                    key={option.source}
                    kind="filter"
                    selected={selected}
                    onClick={() => toggleSource(option.source)}
                    className={cn(!selected && option.liked && "text-primary-800")}
                  >
                    {option.source}
                    <span className={selected ? "text-white/78" : "text-ink-muted"}>
                      {option.count}
                    </span>
                  </Chip>
                );
              })}
            </div>
          </section>
        </div>

        <aside className="min-w-0 space-y-4 max-md:order-last">
          {remainingCount > 0 && (
            <section className="rounded-card border border-mint-line bg-mint-block p-4" aria-labelledby="next-move-heading">
              <h2 id="next-move-heading" className="type-eyebrow text-primary-700">
                Next best move
              </h2>
              <p className="mt-2 type-statement text-ink">Shop protein first, then produce.</p>
              <p className="mt-1.5 text-sm leading-normal text-neutral-600">
                If time is short, skip pantry items that are already marked as backup sides.
              </p>
            </section>
          )}

          <Card padding="none" className="min-w-0 p-4">
            <SectionHeader as="h3" title="Store mode" />
            <div className="mt-2 divide-y divide-hairline-soft">
              {[
                ["hideChecked", "Hide checked"],
                ["keepAwake", "Keep screen awake"],
              ].map(([key, label]) => {
                const settingKey = key as keyof typeof storeMode;
                const enabled = storeMode[settingKey];
                return (
                <button
                  key={key}
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() =>
                    setStoreMode((current) => ({
                      ...current,
                      [settingKey]: !current[settingKey],
                    }))
                  }
                  className="flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left"
                >
                  <span className="min-w-0 break-words text-[15px] font-semibold leading-snug text-ink">
                    {label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 ease-out-soft",
                      enabled ? "bg-primary-700" : "bg-track ring-1 ring-inset ring-hairline-strong"
                    )}
                  >
                    <span
                      className={cn(
                        "h-5 w-5 rounded-full bg-surface shadow-e1 transition-transform duration-200 ease-out-soft",
                        enabled ? "translate-x-6" : "translate-x-1"
                      )}
                    />
                  </span>
                </button>
              );
              })}
            </div>
          </Card>

          <Card padding="none" className="min-w-0 p-4">
            <SectionHeader
              as="h3"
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
                <p role="alert" className="rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-3 text-sm leading-normal text-accent-700">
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
                        <span className="block text-sm font-semibold text-ink">
                          {entry.itemCount} items · {entry.checkedCount} shopped
                        </span>
                        <span className="mt-0.5 block text-xs text-ink-muted">
                          {new Date(entry.savedAt).toLocaleDateString([], {
                            month: "short",
                            day: "numeric",
                            hour: "numeric",
                            minute: "2-digit",
                          })}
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
                        onClick={() => requestRestore(entry)}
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
              {confirmAction?.type === "restore" && confirmPanel}
            </div>
          </Card>
        </aside>

        <section className="min-w-0 md:col-span-2" aria-label="Grocery list">
          {filteredItems.length > 0 && (
          <>
            <div className="space-y-4 md:hidden" data-testid="mobile-grocery-list">
              {groupedItems.map((group) => (
                <section key={group.category} className="min-w-0" aria-labelledby={`aisle-${group.category}`}>
                  <header className="flex min-w-0 items-center justify-between gap-2 px-1 pb-2">
                    <h3 id={`aisle-${group.category}`} className="type-eyebrow min-w-0 truncate text-primary-700">
                      {group.category}
                    </h3>
                    <span className="shrink-0 text-xs font-semibold text-ink-muted">
                      {group.checked}/{group.items.length}
                    </span>
                  </header>
                  <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
              {group.items.map((item) => {
                const details = inferGroceryDetails(item.name, item.amount, item.category);
                const servingSize = item.servingSize ?? details.servingSize;
                const classification = item.classification ?? details.classification;
                const vitaminBenefit = item.vitaminBenefit ?? details.vitaminBenefit;
                const expanded = expandedItemId === item.id;
                return (
                  <article
                    key={item.id}
                    data-testid="mobile-grocery-item"
                    className={cn("min-w-0 px-2 py-1.5", expanded && "bg-page")}
                  >
                    <div className="flex min-w-0 items-start gap-1">
                      {checkbox(item)}
                      <textarea
                        value={item.name}
                        onChange={(event) => updateItem(item.id, { name: event.target.value })}
                        rows={2}
                        data-testid="mobile-grocery-name"
                        className={cn(
                          "min-h-11 min-w-0 flex-1 resize-none overflow-hidden whitespace-pre-wrap break-words rounded-inner bg-transparent px-1.5 py-[11px] text-[15px] font-semibold leading-snug text-ink outline-none transition [field-sizing:content] focus:bg-surface focus:ring-2 focus:ring-primary-500",
                          item.checked && "text-ink-subtle line-through"
                        )}
                        aria-label={`Edit item name for ${item.name}`}
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className={removeClass}
                      >
                        <Trash2 className="size-4" strokeWidth={2} />
                      </button>
                    </div>

                    <div className="min-w-0 pl-[54px] pr-1">
                      <p className="min-w-0 break-words text-xs text-ink-muted">
                        <span>Recipe:</span>{" "}
                        {recipeHrefBySource.has(item.source) ? (
                          <Link
                            href={recipeHrefBySource.get(item.source)!}
                            className="font-semibold text-primary-700 underline decoration-primary-300 underline-offset-2 hover:text-primary-800"
                          >
                            {item.source}
                          </Link>
                        ) : (
                          item.source
                        )}
                      </p>
                    </div>
                    <div className="min-w-0 pl-1 pr-1 min-[380px]:pl-[54px]">
                      <div className="mt-1.5 flex min-w-0 items-center gap-1.5">
                        <span className="sr-only">Quantity</span>
                        <button
                          type="button"
                          onClick={() => adjustAmount(item, -1)}
                          className={stepperClass}
                          aria-label={`Reduce quantity for ${item.name}`}
                        >
                          <Minus className="size-4" strokeWidth={2.4} />
                        </button>
                        <input
                          value={item.amount}
                          onChange={(event) => updateItem(item.id, { amount: event.target.value })}
                          className={cn(fieldClass, "flex-1 px-3 text-center font-semibold")}
                          aria-label={`Edit quantity for ${item.name}`}
                        />
                        <button
                          type="button"
                          onClick={() => adjustAmount(item, 1)}
                          className={stepperClass}
                          aria-label={`Increase quantity for ${item.name}`}
                        >
                          <Plus className="size-4" strokeWidth={2.4} />
                        </button>
                        {/* Serving/category/benefit are planning-time edits — collapsed so
                            in-store check-offs stay a short scroll. */}
                        <button
                          type="button"
                          onClick={() => setExpandedItemId(expanded ? null : item.id)}
                          aria-expanded={expanded}
                          aria-label={`${expanded ? "Hide" : "Show"} details for ${item.name}`}
                          className="fw-press flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-primary-700 transition-colors hover:bg-primary-50"
                        >
                          <ChevronDown
                            className={cn(
                              "size-5 transition-transform duration-200 ease-out-soft",
                              expanded && "rotate-180"
                            )}
                            strokeWidth={2}
                          />
                        </button>
                      </div>

                    {expanded && (
                      <div className="pb-2">
                        <div className="mt-2 grid min-w-0 gap-2.5 min-[360px]:grid-cols-2">
                          <label className="min-w-0 text-xs font-semibold text-ink-muted">
                            Serving
                            <input
                              value={servingSize}
                              onChange={(event) => updateItem(item.id, { servingSize: event.target.value })}
                              className={cn(fieldClass, "mt-1 px-3 font-normal")}
                              aria-label={`Edit serving size for ${item.name}`}
                            />
                          </label>
                          <label className="min-w-0 text-xs font-semibold text-ink-muted">
                            Category
                            <select
                              value={item.category}
                              onChange={(event) => updateItem(item.id, { category: event.target.value as GroceryCategory })}
                              className={cn(fieldClass, "mt-1 px-3 font-semibold")}
                              aria-label={`Edit category for ${item.name}`}
                            >
                              {CATEGORY_OPTIONS.map((category) => (
                                <option key={category} value={category}>{category}</option>
                              ))}
                            </select>
                          </label>
                        </div>

                        <div className="mt-2.5 flex min-w-0 flex-wrap gap-1.5">
                          <span className="max-w-full break-words rounded-full bg-surface px-2.5 py-1 text-xs font-bold text-ink-muted">{classification}</span>
                          <span className="max-w-full break-words rounded-full bg-mint-block px-2.5 py-1 text-xs font-bold text-primary-800">{vitaminBenefit}</span>
                        </div>
                      </div>
                    )}
                    </div>
                  </article>
                );
              })}
                  </div>
                </section>
              ))}
            </div>
            <div className="hidden overflow-x-auto rounded-card border border-hairline bg-surface shadow-e2 md:block">
              <table className="w-full min-w-[980px] border-separate border-spacing-0 text-left">
                <thead>
                  <tr className="bg-page">
                    <th scope="col" className="type-eyebrow w-14 px-3 py-3 text-ink-muted">Done</th>
                    <th scope="col" className="type-eyebrow min-w-[11rem] px-3 py-3 text-ink-muted">Item</th>
                    <th scope="col" className="type-eyebrow px-3 py-3 text-ink-muted">Quantity</th>
                    <th scope="col" className="type-eyebrow px-3 py-3 text-ink-muted">Serving</th>
                    <th scope="col" className="type-eyebrow px-3 py-3 text-ink-muted">Category</th>
                    <th scope="col" className="type-eyebrow px-3 py-3 text-ink-muted">Recipe</th>
                    <th scope="col" className="type-eyebrow px-3 py-3 text-ink-muted">Benefit</th>
                    <th scope="col" className="type-eyebrow w-20 px-3 py-3 text-right text-ink-muted">Actions</th>
                  </tr>
                </thead>
                {groupedItems.map((group) => (
                <tbody key={group.category}>
                  {/* Aisle band — the same grouping the phone list uses, so both
                      breakpoints teach the list the same way. */}
                  <tr>
                    <th
                      scope="colgroup"
                      colSpan={8}
                      className="border-t border-hairline px-4 pb-2 pt-4 text-left"
                    >
                      <span className="flex items-center gap-3">
                        <span className="type-eyebrow text-primary-700">
                          {group.category}
                        </span>
                        <span className="text-xs font-semibold text-ink-muted">
                          {group.checked}/{group.items.length}
                        </span>
                      </span>
                    </th>
                  </tr>
                  {group.items.map((item) => {
                    const details = inferGroceryDetails(item.name, item.amount, item.category);
                    const servingSize = item.servingSize ?? details.servingSize;
                    const classification = item.classification ?? details.classification;
                    const vitaminBenefit = item.vitaminBenefit ?? details.vitaminBenefit;
                    return (
                      <tr
                        key={item.id}
                        className="text-sm text-ink-muted transition-colors hover:bg-page"
                      >
                        <td className="border-t border-hairline-soft px-2 py-1.5 align-middle">
                          {checkbox(item)}
                        </td>
                        <td className="min-w-[11rem] border-t border-hairline-soft px-3 py-1.5 align-middle">
                          <input
                            value={item.name}
                            onChange={(event) => updateItem(item.id, { name: event.target.value })}
                            className={cn(
                              "min-h-11 w-full min-w-[11rem] rounded-full bg-transparent px-3 text-[15px] font-semibold text-ink outline-none transition focus:bg-surface focus:ring-2 focus:ring-primary-500",
                              item.checked && "text-ink-subtle line-through"
                            )}
                            aria-label={`Edit item name for ${item.name}`}
                          />
                        </td>
                        <td className="border-t border-hairline-soft px-3 py-1.5 align-middle">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => adjustAmount(item, -1)}
                              className={stepperClass}
                              aria-label={`Reduce quantity for ${item.name}`}
                            >
                              <Minus className="size-4" strokeWidth={2.4} />
                            </button>
                            <input
                              value={item.amount}
                              onChange={(event) => updateItem(item.id, { amount: event.target.value })}
                              className={cn(fieldClass, "w-24 px-3 text-sm font-semibold")}
                              aria-label={`Edit quantity for ${item.name}`}
                            />
                            <button
                              type="button"
                              onClick={() => adjustAmount(item, 1)}
                              className={stepperClass}
                              aria-label={`Increase quantity for ${item.name}`}
                            >
                              <Plus className="size-4" strokeWidth={2.4} />
                            </button>
                          </div>
                        </td>
                        <td className="border-t border-hairline-soft px-3 py-1.5 align-middle">
                          <input
                            value={servingSize}
                            onChange={(event) => updateItem(item.id, { servingSize: event.target.value })}
                            className={cn(fieldClass, "w-32 px-3 text-sm")}
                            aria-label={`Edit serving size for ${item.name}`}
                          />
                        </td>
                        <td className="border-t border-hairline-soft px-3 py-1.5 align-middle">
                          <select
                            value={item.category}
                            onChange={(event) => updateItem(item.id, { category: event.target.value as GroceryCategory })}
                            className={cn(fieldClass, "w-auto px-3 text-sm font-semibold")}
                            aria-label={`Edit category for ${item.name}`}
                          >
                            {CATEGORY_OPTIONS.map((category) => (
                              <option key={category} value={category}>
                                {category}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="border-t border-hairline-soft px-3 py-1.5 align-middle">
                          {recipeHrefBySource.has(item.source) ? (
                            <Link
                              href={recipeHrefBySource.get(item.source)!}
                              className="font-semibold text-primary-700 underline decoration-primary-300 underline-offset-2 hover:text-primary-800"
                            >
                              {item.source}
                            </Link>
                          ) : (
                            <span className="text-ink-muted">{item.source}</span>
                          )}
                        </td>
                        <td className="border-t border-hairline-soft px-3 py-1.5 align-middle">
                          <div className="flex flex-col items-start gap-1">
                            <span className="max-w-[9rem] truncate rounded-full bg-page px-2.5 py-1 text-xs font-bold text-ink-muted" title={classification}>
                              {classification}
                            </span>
                            <span className="max-w-[9rem] truncate rounded-full bg-mint-block px-2.5 py-1 text-xs font-bold text-primary-800" title={vitaminBenefit}>
                              {vitaminBenefit}
                            </span>
                          </div>
                        </td>
                        <td className="border-t border-hairline-soft px-3 py-1.5 text-right align-middle">
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label={`Remove ${item.name}`}
                            className={cn(removeClass, "ml-auto")}
                          >
                            <Trash2 className="size-4" strokeWidth={2} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                ))}
              </table>
            </div>
          </>
          )}
          {listLoaded && filteredItems.length === 0 && (
            <EmptyState
              icon={ShoppingBasket}
              title="Nothing to shop"
              description="Items from your planned meals will appear here, or add one manually. Clear recipe filters if you expected more rows."
            />
          )}
        </section>
      </div>
    </div>
  );
}
