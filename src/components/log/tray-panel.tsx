"use client";

import { forwardRef } from "react";
import { ChevronUp, Pencil, X } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Stepper } from "@/components/patterns/stepper";
import { BudgetMeters, MacroSplit, MacroTiles, mealWord } from "@/components/log/log-parts";
import { cn } from "@/lib/utils/cn";
import { formatMealType, type MacroTotals, type MealType } from "@/lib/fuelwell-data";
import { formatServings, mealTray, trayItemTotals, trayMealName, type TrayItem } from "@/lib/log/meal-tray";

type TrayProps = {
  mealType: MealType;
  items: TrayItem[];
  name: string;
  totals: MacroTotals;
  eaten: MacroTotals;
  targets: MacroTotals | null;
  saving: boolean;
  onLog: () => void;
};

function itemsWord(count: number) {
  return `${count} ${count === 1 ? "item" : "items"}`;
}

function LogTrayButton({ mealType, totals, saving, onLog, className }: Pick<TrayProps, "mealType" | "totals" | "saving" | "onLog"> & { className?: string }) {
  return (
    <button
      type="button"
      onClick={onLog}
      disabled={saving}
      aria-busy={saving || undefined}
      className={cn(
        "fw-press inline-flex min-h-12 items-center justify-center rounded-full bg-primary-700 px-5 text-[15px] font-bold text-white transition-colors hover:bg-primary-800 disabled:opacity-60",
        className,
      )}
    >
      {saving ? "Logging…" : `Log ${mealWord(mealType)} · ${totals.calories.toLocaleString()} kcal`}
    </button>
  );
}

function NameField({ items, name }: { items: TrayItem[]; name: string }) {
  return (
    <label className="flex min-h-12 items-center gap-3 rounded-full bg-surface pl-4 pr-3 ring-1 ring-inset ring-hairline-strong focus-within:ring-2 focus-within:ring-primary-500">
      <span className="shrink-0 text-sm font-semibold text-ink-muted">Name</span>
      <input
        value={name}
        onChange={(event) => mealTray.rename(event.target.value)}
        placeholder={trayMealName(items)}
        maxLength={200}
        aria-label="Meal name"
        className="min-w-0 flex-1 bg-transparent text-base text-ink placeholder:text-ink focus:outline-none focus-visible:outline-none!"
      />
      <Pencil className="size-4 shrink-0 text-ink-muted" strokeWidth={2} aria-hidden="true" />
    </label>
  );
}

function TrayRows({ items, stepper }: { items: TrayItem[]; stepper: boolean }) {
  return (
    <ul className="overflow-hidden rounded-card border border-hairline bg-surface">
      {items.map((item) => {
        const totals = trayItemTotals(item);
        return (
          <li key={item.id} className="flex items-center gap-2 border-b border-hairline-soft py-2.5 pl-4 pr-1.5 last:border-b-0">
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-[15px] font-semibold leading-snug text-ink">{item.name}</p>
              <p className="text-[13px] text-ink-muted">
                {!stepper && item.servings !== 1 ? `${formatServings(item.servings)} × ` : ""}
                {item.portionLabel} · {totals.calories.toLocaleString()} kcal
              </p>
            </div>
            {stepper && (
              <Stepper
                size="sm"
                label={`Servings of ${item.name}`}
                value={item.servings}
                onChange={(value) => mealTray.setServings(item.id, value)}
                min={0.5}
                max={10}
                step={0.5}
                valueText={`${formatServings(item.servings)} servings`}
                tabbableButtons
              />
            )}
            <button
              type="button"
              onClick={() => mealTray.remove(item.id)}
              aria-label={`Remove ${item.name}`}
              className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-page hover:text-ink"
            >
              <X className="size-4" strokeWidth={2.4} aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** Phone: the mint tray above the tab bar while foods are being added (LOG-02). */
export const MealTrayBar = forwardRef<HTMLButtonElement, TrayProps & { onOpen: () => void; open: boolean }>(function MealTrayBar(
  { mealType, items, totals, eaten, targets, saving, onLog, onOpen, open },
  ref,
) {
  const left = targets
    ? {
        calories: Math.round(targets.calories - eaten.calories - totals.calories),
        protein: Math.round(targets.protein - eaten.protein - totals.protein),
      }
    : null;
  return (
    <section
      aria-label={`Current ${mealWord(mealType)}`}
      className="fixed inset-x-2 bottom-[calc(var(--fw-nav-clearance)+0.5rem)] z-30 rounded-card border border-mint-line bg-mint-block p-4 shadow-e4 lg:hidden"
    >
      <div className="flex items-center justify-between gap-3">
        <button
          ref={ref}
          type="button"
          onClick={onOpen}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Open current meal, ${itemsWord(items.length)}`}
          className="fw-press -my-2 inline-flex min-h-11 items-center gap-1.5 type-eyebrow text-primary-700"
        >
          {formatMealType(mealType)} · {itemsWord(items.length)}
          <ChevronUp className="size-4" strokeWidth={2.4} aria-hidden="true" />
        </button>
        <p className="whitespace-nowrap">
          <span className="type-figure text-[26px] text-ink">{totals.calories.toLocaleString()}</span>
          <span className="ml-1 text-sm text-ink-muted">kcal</span>
        </p>
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Foods in this meal">
        {items.slice(0, 3).map((item) => (
          <li
            key={item.id}
            className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-[13px] font-semibold text-ink ring-1 ring-inset ring-hairline"
          >
            <span className="min-w-0 [overflow-wrap:anywhere]">{item.name}</span>
            <span className="shrink-0 text-ink-muted">{trayItemTotals(item).calories}</span>
          </li>
        ))}
        {items.length > 3 && (
          <li className="inline-flex shrink-0 items-center rounded-full bg-surface px-3 py-1.5 text-[13px] font-semibold text-ink-muted ring-1 ring-inset ring-hairline">
            +{items.length - 3}
          </li>
        )}
      </ul>
      <MacroSplit totals={totals} className="mt-3" />
      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm font-bold text-primary-800">
          {left ? (left.calories >= 0 ? `Leaves ${left.calories.toLocaleString()} kcal · ${Math.max(0, left.protein)}g protein` : `${Math.abs(left.calories).toLocaleString()} kcal over today`) : ""}
        </p>
        <button
          type="button"
          onClick={onLog}
          disabled={saving}
          className="fw-press inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-primary-700 px-5 text-[15px] font-bold text-white transition-colors hover:bg-primary-800 disabled:opacity-60"
        >
          {saving ? "Logging…" : `Log ${mealWord(mealType)}`}
        </button>
      </div>
    </section>
  );
});

/** Phone: the tray opened, with name, steppers, totals and what is left after it. */
export function MealTraySheet({ open, onOpenChange, ...props }: TrayProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow={`${formatMealType(props.mealType)} · ${itemsWord(props.items.length)}`}
      title="Current meal"
      closeLabel="Close current meal"
      foot={props.items.length > 0 ? <LogTrayButton {...props} className="w-full" /> : undefined}
    >
      {props.items.length === 0 ? (
        <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-4 text-center text-sm text-ink-muted">
          Nothing here yet. Tap + on a food to add it.
        </p>
      ) : (
        <div className="space-y-4">
          <NameField items={props.items} name={props.name} />
          <TrayRows items={props.items} stepper />
          <MacroTiles totals={props.totals} />
          <BudgetMeters eaten={props.eaten} adding={props.totals} targets={props.targets} verbose={false} />
        </div>
      )}
    </Sheet>
  );
}

/** Desktop: the tray is the right column's first card (LOG-08). */
export function MealTrayPanel(props: TrayProps) {
  return (
    <section
      aria-label={`Current ${mealWord(props.mealType)}`}
      className="space-y-3 rounded-card border border-mint-line bg-mint-block p-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <p className="type-eyebrow text-primary-700">
          {formatMealType(props.mealType)} · {itemsWord(props.items.length)}
        </p>
        <p className="whitespace-nowrap">
          <span className="type-figure text-[26px] text-ink">{props.totals.calories.toLocaleString()}</span>
          <span className="ml-1 text-sm text-ink-muted">kcal</span>
        </p>
      </div>
      {props.items.length === 0 ? (
        <p className="rounded-inner border-[1.5px] border-dashed border-mint-line bg-surface/60 p-4 text-sm leading-normal text-ink-muted">
          Tap + on a food to build your {mealWord(props.mealType)} here, then log it as one meal.
        </p>
      ) : (
        <>
          <NameField items={props.items} name={props.name} />
          <TrayRows items={props.items} stepper={false} />
          <MacroTiles totals={props.totals} />
          <BudgetMeters eaten={props.eaten} adding={props.totals} targets={props.targets} verbose={false} />
          <LogTrayButton {...props} className="w-full" />
        </>
      )}
    </section>
  );
}
