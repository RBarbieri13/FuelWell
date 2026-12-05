"use client";

import { useState } from "react";
import { Check, Plus, ShoppingBasket } from "lucide-react";
import type { ArtifactSpec, GroceryItem } from "@/lib/coach/types";
import { groceryItemKey, normalizeGroceryInput } from "@/lib/grocery-normalization";
import { cn } from "@/lib/utils/cn";
import type { ArtifactCardProps } from "./contract";
import { CardPageLink, CardPill, CoachCard } from "./card-family";

type GroceryListArtifact = ArtifactSpec & {
  items: GroceryItem[];
  added?: string[];
  toggled?: string;
  cleared?: boolean;
};

export function GroceryListCard({ artifact, onAction }: ArtifactCardProps<GroceryListArtifact>) {
  const [draft, setDraft] = useState("");
  const items = (artifact.items ?? []).map((item) => {
    const normalized = normalizeGroceryInput(item.name, item.quantity);
    return { ...item, name: normalized.name, quantity: normalized.quantity ?? item.quantity ?? "1 item" };
  });
  const changedKeys = new Set([
    ...(artifact.added ?? []).map((name) => groceryItemKey(name)),
    ...(artifact.toggled ? [groceryItemKey(artifact.toggled)] : []),
  ]);
  const boughtCount = items.filter((item) => item.checked).length;

  const added = (artifact.added ?? []).map((name) => normalizeGroceryInput(name).name);
  const title = artifact.cleared
    ? "List cleared"
    : artifact.toggled
      ? `Updated ${normalizeGroceryInput(artifact.toggled).name}`
      : added.length > 0
        ? added.length <= 2
          ? `Added ${added.join(" and ")}`
          : `${added.length} items added`
        : items.length === 0
          ? "Nothing on the list"
          : `${items.length - boughtCount} to buy`;
  const [adding, setAdding] = useState(false);

  function submitAdd() {
    const { name, quantity } = normalizeGroceryInput(draft);
    if (!name) return;
    onAction({ kind: "invoke_tool", name: "add_grocery_item", input: { name, quantity } });
    setDraft("");
    setAdding(false);
  }

  return (
    <CoachCard
      icon={ShoppingBasket}
      eyebrow="Groceries"
      aside={items.length > 0 ? `${boughtCount} of ${items.length} bought` : undefined}
      title={title}
      label="Grocery list"
      actions={
        adding ? (
          <div className="flex w-full items-center gap-2">
            <input
              type="text"
              value={draft}
              autoFocus
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  submitAdd();
                }
                if (e.key === "Escape") setAdding(false);
              }}
              placeholder="Add an item"
              aria-label="New grocery item"
              className="h-11 min-w-0 flex-1 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset ring-hairline-strong placeholder:text-ink-subtle focus-visible:outline-none! focus-visible:ring-2 focus-visible:ring-primary-500"
            />
            <CardPill primary aria-label="Add item to grocery list" onClick={submitAdd} disabled={!draft.trim()}>
              Add
            </CardPill>
          </div>
        ) : (
          <>
            <CardPill onClick={() => setAdding(true)}>
              <Plus className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
              Add item
            </CardPill>
            <CardPageLink href="/app/grocery-list">Open Groceries</CardPageLink>
          </>
        )
      }
    >
      {items.length === 0 ? (
        <p className="rounded-inner bg-page px-3.5 py-3 text-sm leading-normal text-ink-muted">
          Add an item and it lands on the Groceries page too.
        </p>
      ) : (
        <ul className="max-h-72 min-w-0 divide-y divide-hairline-soft overflow-y-auto overflow-x-hidden rounded-inner bg-page">
          {items.map((item) => {
            const changed = changedKeys.has(groceryItemKey(item.name));
            return (
              <li key={item.id} className="flex min-h-12 min-w-0 items-center gap-1 pr-3.5 pl-1">
                <button
                  type="button"
                  aria-label={item.checked ? `Mark ${item.name} as not bought` : `Mark ${item.name} as bought`}
                  aria-pressed={item.checked}
                  onClick={() => onAction({ kind: "invoke_tool", name: "check_grocery_item", input: { item: item.id } })}
                  className="fw-press flex size-11 shrink-0 items-center justify-center rounded-full"
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-check transition-colors duration-200 ease-out-soft",
                      item.checked ? "bg-primary-700 text-white" : "bg-surface ring-[1.5px] ring-inset ring-ink-subtle",
                    )}
                  >
                    {item.checked && <Check className="size-[13px]" strokeWidth={3} />}
                  </span>
                </button>
                <span
                  className={cn(
                    "min-w-0 flex-1 break-words text-[15px] font-semibold leading-snug",
                    item.checked ? "text-ink-subtle line-through" : "text-ink",
                  )}
                >
                  {item.name}
                  {changed && <span className="sr-only"> (just changed)</span>}
                </span>
                {changed && !item.checked && (
                  <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-primary-700">New</span>
                )}
                <span className="shrink-0 text-[13px] text-ink-muted">{item.quantity ?? "1 item"}</span>
              </li>
            );
          })}
        </ul>
      )}
    </CoachCard>
  );
}
