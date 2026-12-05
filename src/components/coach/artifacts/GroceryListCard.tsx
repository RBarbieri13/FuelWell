"use client";

import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProgressMeter } from "@/components/ui/progress-meter";
import type { ArtifactSpec, GroceryItem } from "@/lib/coach/types";
import { groceryItemKey, normalizeGroceryInput } from "@/lib/grocery-normalization";
import { cn } from "@/lib/utils/cn";
import type { ArtifactCardProps } from "./contract";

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

  const contextLine = artifact.cleared
    ? "List cleared"
    : artifact.toggled
      ? `Updated ${normalizeGroceryInput(artifact.toggled).name}`
      : artifact.added && artifact.added.length > 0
        ? `Added ${artifact.added.map((name) => normalizeGroceryInput(name).name).join(", ")}`
        : null;
  // Clearing the list removes things; it should not wear the same green as an add.
  const contextIsRemoval = Boolean(artifact.cleared);

  function submitAdd() {
    const { name, quantity } = normalizeGroceryInput(draft);
    if (!name) return;
    onAction({ kind: "invoke_tool", name: "add_grocery_item", input: { name, quantity } });
    setDraft("");
  }

  return (
    <div className="min-w-0 max-w-full rounded-card border border-hairline bg-surface p-4 shadow-e2">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h3 className="type-card-title min-w-0 text-ink">Grocery list</h3>
        {items.length > 0 && (
          <Badge variant="neutral" size="sm" className="shrink-0">
            {boughtCount}/{items.length} bought
          </Badge>
        )}
      </div>

      {items.length > 0 && (
        <ProgressMeter
          className="mt-2.5"
          size="sm"
          value={boughtCount}
          target={items.length}
          color="var(--color-primary-500)"
          label={`${boughtCount} of ${items.length} items bought`}
        />
      )}

      {contextLine && (
        <p
          className={cn(
            "mt-2.5 flex max-w-full items-start gap-1.5 rounded-inner px-2.5 py-1.5 text-xs font-bold",
            contextIsRemoval ? "bg-lemon-50 text-lemon-700" : "bg-mint-block text-primary-800"
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              "mt-1 size-1.5 shrink-0 rounded-full",
              contextIsRemoval ? "bg-lemon-500" : "bg-primary-500"
            )}
          />
          <span className="min-w-0 break-words">{contextLine}</span>
        </p>
      )}

      {items.length === 0 ? (
        <div className="mt-3 rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center">
          <p className="text-[15px] font-semibold text-ink">Nothing on the list</p>
          <p className="mt-1 text-sm leading-normal text-ink-muted">
            Add an item below and it lands on the Groceries page too.
          </p>
        </div>
      ) : (
        <div className="mt-3 max-h-72 min-w-0 max-w-full overflow-y-auto overflow-x-hidden rounded-inner border border-hairline">
          <div className="grid min-w-0 grid-cols-[2.75rem_minmax(0,1fr)] bg-page px-2 py-2 text-xs font-semibold text-ink-muted sm:grid-cols-[3.75rem_minmax(0,1fr)_7.25rem] sm:px-3">
            <div aria-hidden="true" />
            <div>Item</div>
            <div className="hidden sm:block">Quantity</div>
          </div>
          {items.map((item) => {
            const changed = changedKeys.has(groceryItemKey(item.name));
            return (
              <div
                key={item.id}
                className={cn(
                  "relative grid min-h-12 min-w-0 grid-cols-[2.75rem_minmax(0,1fr)] items-center border-t border-hairline-soft px-2 py-1.5 sm:grid-cols-[3.75rem_minmax(0,1fr)_7.25rem] sm:px-3",
                  changed ? "bg-mint-block" : "bg-surface"
                )}
              >
                {changed && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 w-1 bg-primary-500"
                  />
                )}
                <button
                  type="button"
                  aria-label={
                    item.checked ? `Mark ${item.name} as not bought` : `Mark ${item.name} as bought`
                  }
                  aria-pressed={item.checked}
                  onClick={() =>
                    onAction({
                      kind: "invoke_tool",
                      name: "check_grocery_item",
                      input: { item: item.id },
                    })
                  }
                  className="fw-press flex size-11 items-center justify-center rounded-full hover:bg-page"
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-check transition-colors duration-200 ease-out-soft",
                      item.checked
                        ? "bg-primary-700 text-white"
                        : "bg-surface ring-[1.5px] ring-inset ring-ink-subtle"
                    )}
                  >
                    {item.checked && <Check className="size-[13px]" strokeWidth={3} />}
                  </span>
                </button>
                <div className="min-w-0 py-1">
                  <span
                    className={cn(
                      "block min-w-0 break-words text-[15px] font-semibold leading-snug transition-colors duration-200 ease-out-soft",
                      item.checked ? "text-ink-subtle line-through" : "text-ink"
                    )}
                  >
                    {item.name}
                  </span>
                  <span className="mt-1 inline-flex max-w-full break-words rounded-full bg-page px-2.5 py-1 text-xs font-bold text-ink-muted sm:hidden">
                    {item.quantity ?? "1 item"}
                  </span>
                </div>
                <span className="hidden min-w-0 break-words rounded-full bg-page px-3 py-1.5 text-center text-xs font-bold text-ink-muted sm:block">
                  {item.quantity ?? "1 item"}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2 border-t border-hairline-soft pt-3">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              submitAdd();
            }
          }}
          placeholder="Add an item"
          aria-label="New grocery item"
          className="h-12 min-w-0 flex-1 rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset ring-hairline-strong placeholder:text-ink-subtle focus-visible:outline-none! focus-visible:ring-2 focus-visible:ring-primary-500"
        />
        <Button
          type="button"
          size="icon"
          aria-label="Add item to grocery list"
          onClick={submitAdd}
          disabled={!draft.trim()}
        >
          <Plus className="size-4" strokeWidth={2.5} />
        </Button>
      </div>
    </div>
  );
}
