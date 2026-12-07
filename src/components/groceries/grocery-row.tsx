"use client";

import { ChevronRight, House } from "lucide-react";
import { Check } from "@/components/ui/check";
import { cn } from "@/lib/utils/cn";
import type { RichGroceryItem } from "@/lib/use-grocery-list";
import { useUnits } from "@/components/settings/use-units";
import { groceryAmountIn } from "./grocery-amount";

/**
 * One store-aisle row (PLN-04, PLN-11): a large check, the name and its
 * recipe, a Have it pill while the item is still to buy, and the quantity.
 * Tapping the name opens the editor; everything else is one tap in the aisle.
 */
export function GroceryRow({
  item,
  selected,
  onCheck,
  onHave,
  onOpen,
}: {
  item: RichGroceryItem;
  selected?: boolean;
  onCheck: (checked: boolean) => void;
  onHave: (have: boolean) => void;
  onOpen: () => void;
}) {
  const amount = groceryAmountIn(item.amount, useUnits().units);
  const home = Boolean(item.have) && !item.checked;
  const open = !item.checked && !home;
  return (
    <li
      data-testid="mobile-grocery-item"
      className={cn(
        "relative flex min-h-[68px] min-w-0 items-center gap-2 py-2 pr-3 pl-1.5 transition-colors max-[359px]:flex-wrap md:gap-2.5 md:pr-4",
        home && "bg-page",
        selected && "bg-mint-block",
      )}
    >
      <span className="flex h-11 w-10 shrink-0 items-center justify-center">
        {home ? (
          <button
            type="button"
            onClick={() => onHave(false)}
            aria-label={`Back to buy: ${item.name}`}
            className="relative flex size-7 items-center justify-center rounded-check text-primary-700 ring-[1.5px] ring-inset ring-primary-700 after:absolute after:left-1/2 after:top-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] hover:bg-primary-50"
          >
            <House aria-hidden="true" className="size-4" strokeWidth={2.2} />
          </button>
        ) : (
          <Check
            checked={item.checked}
            onCheckedChange={onCheck}
            aria-label={item.checked ? `Uncheck ${item.name}` : `Check ${item.name}`}
            className="size-7"
          />
        )}
      </span>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Edit ${item.name}`}
        className="min-w-0 flex-1 self-stretch py-1 text-left after:absolute after:inset-y-0 after:right-0 after:left-12 after:content-[''] max-[359px]:basis-[calc(100%-3rem)]"
      >
        <span
          data-testid="mobile-grocery-name"
          className={cn(
            "block break-words text-base leading-snug font-semibold text-ink",
            item.checked && "text-ink-subtle line-through",
            home && "text-ink-muted",
          )}
        >
          {item.name}
        </span>
        <span className="mt-0.5 block break-words text-[13px] text-ink-muted">
          {home ? "At home · not on this trip" : item.source}
          <span className="sm:hidden"> · {amount}</span>
        </span>
      </button>
      {open && (
        <button
          type="button"
          onClick={() => onHave(true)}
          aria-label={`Have ${item.name} at home`}
          className="fw-press relative z-[1] inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-surface px-3.5 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50 max-[359px]:mb-1 max-[359px]:ml-12 sm:h-9 sm:after:absolute sm:after:inset-x-0 sm:after:-inset-y-1 sm:after:content-['']"
        >
          <House aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
          <span>Have it</span>
        </button>
      )}
      <span
        className={cn(
          "pointer-events-none relative max-w-[38%] shrink-0 truncate rounded-full px-3 py-1.5 text-[13px] font-bold max-sm:hidden",
          home ? "bg-transparent text-ink" : "bg-page text-ink",
          item.checked && "text-ink-muted",
        )}
      >
        {amount}
      </span>
      <ChevronRight aria-hidden="true" className="hidden size-4 shrink-0 text-ink-muted lg:block" strokeWidth={2.2} />
    </li>
  );
}
