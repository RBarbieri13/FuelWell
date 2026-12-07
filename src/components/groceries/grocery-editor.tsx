"use client";

import { useState } from "react";
import Link from "next/link";
import { Minus, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/utils/cn";
import { SECTION_ORDER, stepAmount } from "@/lib/grocery-logic";
import { inferGroceryDetails, type GroceryCategory, type RichGroceryItem } from "@/lib/use-grocery-list";
import { useUnits } from "@/components/settings/use-units";
import { groceryAmountIn } from "./grocery-amount";

export type GroceryPatch = Partial<Pick<RichGroceryItem, "name" | "amount" | "category" | "servingSize">>;

const field =
  "min-h-11 w-full min-w-0 rounded-full bg-surface px-4 text-base text-ink outline-none ring-1 ring-inset ring-hairline-strong transition placeholder:text-ink-subtle focus:ring-2 focus:ring-primary-500";
const round =
  "fw-press flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50";

/**
 * Name, amount, serving and section for one item (PLN-04 edit sheet, PLN-10
 * detail pane). Typed fields save when they lose focus, so a half-typed name
 * is never written; the steppers and section chips save at once.
 */
export function GroceryEditor({
  item,
  recipeHref,
  onChange,
}: {
  item: RichGroceryItem;
  recipeHref?: string;
  onChange: (patch: GroceryPatch) => void;
}) {
  const [name, setName] = useState(item.name);
  const shownAmount = groceryAmountIn(item.amount, useUnits().units);
  const [amount, setAmount] = useState(shownAmount);
  const details = inferGroceryDetails(item.name, item.amount, item.category);
  const [serving, setServing] = useState(item.servingSize ?? details.servingSize ?? "");
  const classification = item.classification ?? details.classification;
  const benefit = item.vitaminBenefit ?? details.vitaminBenefit;

  const commitName = () => {
    const next = name.trim();
    if (next && next !== item.name) onChange({ name: next });
    else setName(item.name);
  };
  const commitAmount = (next: string) => {
    const value = next.trim();
    if (value && value !== shownAmount) onChange({ amount: value });
    else setAmount(shownAmount);
  };
  const step = (delta: number) => {
    const next = stepAmount(amount, delta);
    setAmount(next);
    onChange({ amount: next });
  };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <label className="block min-w-0">
        <span className="type-label text-ink">Name</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={commitName}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          aria-label={`Edit item name for ${item.name}`}
          className={cn(field, "mt-1.5 h-14 font-heading text-[22px]")}
        />
      </label>

      <div className="min-w-0">
        <p id={`amount-${item.id}`} className="type-label text-ink">Amount</p>
        <div className="mt-1.5 flex min-w-0 items-center gap-2">
          <button type="button" onClick={() => step(-1)} className={round} aria-label={`Reduce quantity for ${item.name}`}>
            <Minus aria-hidden="true" className="size-4" strokeWidth={2.4} />
          </button>
          <input
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            onBlur={(event) => commitAmount(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
            aria-label={`Edit quantity for ${item.name}`}
            className={cn(field, "flex-1 text-center text-lg font-semibold")}
          />
          <button type="button" onClick={() => step(1)} className={round} aria-label={`Increase quantity for ${item.name}`}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={2.4} />
          </button>
        </div>
      </div>

      <div className="grid min-w-0 gap-4 min-[360px]:grid-cols-2">
        <label className="block min-w-0">
          <span className="type-label text-ink">Serving</span>
          <input
            value={serving}
            onChange={(event) => setServing(event.target.value)}
            onBlur={() => {
              if (serving.trim() && serving !== item.servingSize) onChange({ servingSize: serving.trim() });
            }}
            aria-label={`Edit serving size for ${item.name}`}
            className={cn(field, "mt-1.5")}
          />
        </label>
        <div className="min-w-0">
          <p className="type-label text-ink">Recipe</p>
          <p className="mt-1.5 flex min-h-11 items-center break-words text-base text-ink-muted">
            {recipeHref ? (
              <Link href={recipeHref} className="font-semibold text-primary-700 underline decoration-primary-300 underline-offset-2 hover:text-primary-800">
                {item.source}
              </Link>
            ) : (
              item.source
            )}
          </p>
        </div>
      </div>

      <div className="min-w-0">
        <p id={`section-${item.id}`} className="type-label text-ink">Store section</p>
        <div role="radiogroup" aria-labelledby={`section-${item.id}`} className="mt-1.5 flex flex-wrap gap-2">
          {SECTION_ORDER.map((section: GroceryCategory) => (
            <Chip
              key={section}
              role="radio"
              aria-checked={item.category === section}
              selected={item.category === section}
              onClick={() => {
                if (section !== item.category) onChange({ category: section });
              }}
            >
              {section}
            </Chip>
          ))}
        </div>
      </div>

      <div className="min-w-0">
        <p className="type-label text-ink">Why it is here</p>
        <div className="mt-1.5 flex min-w-0 flex-wrap gap-1.5">
          <span className="max-w-full break-words rounded-full bg-surface px-3 py-1.5 text-xs font-bold text-ink ring-1 ring-inset ring-hairline">{classification}</span>
          <span className="max-w-full break-words rounded-full bg-mint-block px-3 py-1.5 text-xs font-bold text-primary-800">{benefit}</span>
        </div>
      </div>
    </div>
  );
}

function RemoveButton({ name, onRemove, className }: { name: string; onRemove: () => void; className?: string }) {
  return (
    <Button
      variant="secondary"
      size="lg"
      onClick={onRemove}
      aria-label={`Remove ${name}`}
      className={cn("shrink-0 px-5 text-accent-700 hover:bg-accent-50", className)}
    >
      <Trash2 aria-hidden="true" className="size-4" strokeWidth={2.2} />
      Remove
    </Button>
  );
}

/** Phone: the editor in a bottom sheet with Remove and Done. */
export function GroceryEditSheet({
  item,
  recipeHref,
  onChange,
  onRemove,
  onClose,
}: {
  item: RichGroceryItem;
  recipeHref?: string;
  onChange: (patch: GroceryPatch) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      eyebrow={`${item.category} · ${item.source}`}
      title={item.name}
      closeLabel={`Close ${item.name}`}
      foot={
        <>
          <RemoveButton name={item.name} onRemove={onRemove} />
          <Button size="lg" className="min-w-0 flex-1" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <GroceryEditor key={item.id} item={item} recipeHref={recipeHref} onChange={onChange} />
    </Sheet>
  );
}

/** Desktop: the same editor in a pane beside the list (PLN-10). */
export function GroceryDetailPane({
  item,
  recipeHref,
  onChange,
  onRemove,
  onClose,
}: {
  item: RichGroceryItem;
  recipeHref?: string;
  onChange: (patch: GroceryPatch) => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  return (
    <section aria-label={`Edit ${item.name}`} className="rounded-card border border-hairline bg-surface p-5 shadow-e2">
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="type-eyebrow min-w-0 truncate pt-2 text-primary-700">{item.category} · Item</p>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${item.name}`}
          className="fw-press flex size-10 shrink-0 items-center justify-center rounded-full bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
        >
          <X aria-hidden="true" className="size-[18px]" strokeWidth={2} />
        </button>
      </div>
      <GroceryEditor key={item.id} item={item} recipeHref={recipeHref} onChange={onChange} />
      <RemoveButton name={item.name} onRemove={onRemove} className="mt-5" />
    </section>
  );
}
