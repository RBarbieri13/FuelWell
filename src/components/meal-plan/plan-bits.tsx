"use client";

import { CalendarPlus, Check, ChevronRight, Plus, RefreshCcw } from "lucide-react";
import { Plate } from "@/components/patterns/plate";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/badge";
import { MacroMeter, type MacroKey } from "@/components/recipes/recipe-bits";
import { cn } from "@/lib/utils/cn";
import { isPlanned, plannedMacros, type PlanMacros, type WeekSlot } from "@/lib/meal-plan-logic";
import type { PlanDay, PlannedMeal, PlanSlot } from "@/lib/meal-plan-types";
import { sumMeals, type MealRecord } from "@/lib/fuelwell-data";
import { formatShortDate } from "@/lib/calendar-day";

export const mealPlate = (meal: Pick<PlannedMeal, "title" | "slot">) => (
  <Plate kind="food" subject={meal.title} hints={{ category: meal.slot }} />
);

/** What the day log holds for a slot, so a logged row can show it beside the plan (re-audit B26). */
export function loggedCaloriesForSlot(meals: readonly MealRecord[], slot: PlanSlot): number | null {
  const inSlot = meals.filter((meal) => meal.mealType === slot.toLowerCase());
  if (inSlot.length === 0) return null;
  return sumMeals(inSlot).calories;
}

function DoneDot({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white", className)}
    >
      <Check aria-hidden="true" className="size-[11px]" strokeWidth={3} />
      <span className="sr-only">Logged</span>
    </span>
  );
}

/* ------------------------------------------------------------- day strip -- */

/** Seven days, filled ticks for planned slots; a dashed day has no plan yet (PLN-01). */
export function DayStrip({
  week,
  selectedIso,
  todayIso,
  onSelect,
}: {
  week: WeekSlot[];
  selectedIso: string;
  todayIso: string;
  onSelect: (iso: string) => void;
}) {
  return (
    <div className="grid grid-cols-7 gap-1" role="group" aria-label="Days this week">
      {week.map((slot) => {
        const selected = slot.iso === selectedIso;
        const planned = slot.day ? slot.day.meals.filter(isPlanned).length : 0;
        return (
          <button
            key={slot.iso}
            type="button"
            onClick={() => onSelect(slot.iso)}
            aria-pressed={selected}
            aria-current={slot.iso === todayIso ? "date" : undefined}
            aria-label={`${formatShortDate(slot.iso)}${slot.iso === todayIso ? ", today" : ""}${
              slot.day ? `, ${planned} of ${slot.day.meals.length} planned` : ", not planned"
            }`}
            className={cn(
              "fw-press relative flex min-h-[60px] min-w-0 flex-col items-center gap-[3px] rounded-inner pt-2 pb-[7px] transition-colors",
              selected
                ? "bg-primary-950 text-white"
                : slot.day
                  ? "bg-surface text-ink ring-1 ring-inset ring-hairline hover:ring-primary-200"
                  : "border-[1.5px] border-dashed border-primary-200 text-ink hover:bg-surface",
            )}
          >
            {slot.iso === todayIso && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-1.5 right-1.5 size-1.5 rounded-full max-[359px]:top-[2px] max-[359px]:right-auto max-[359px]:left-1/2 max-[359px]:-translate-x-1/2",
                  selected ? "bg-primary-300" : "bg-primary-500",
                )}
              />
            )}
            <span aria-hidden="true" className={cn("text-[11px] leading-none font-semibold", selected ? "text-white/78" : "text-ink-muted")}>
              {slot.label}
            </span>
            <span
              aria-hidden="true"
              className={cn("text-[15px] leading-none font-bold", !slot.day && !selected && "text-ink-muted")}
            >
              {slot.date.split(" ").at(-1)}
            </span>
            <span aria-hidden="true" className="mt-0.5 flex h-1 w-[30px] max-w-[80%] gap-0.5">
              {slot.day?.meals.map((meal) => (
                <i
                  key={meal.slot}
                  className={cn(
                    "h-1 flex-1 rounded-full",
                    selected
                      ? isPlanned(meal) ? "bg-primary-300" : "bg-white/25"
                      : isPlanned(meal) ? "bg-primary-500" : "bg-track",
                  )}
                />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------ macro bars -- */

const BAR_ROWS: Array<{ key: MacroKey; label: string; short: string; unit: string }> = [
  { key: "calories", label: "Calories", short: "K", unit: "" },
  { key: "protein", label: "Protein", short: "P", unit: "g" },
  { key: "carbs", label: "Carbs", short: "C", unit: "g" },
  { key: "fat", label: "Fat", short: "F", unit: "g" },
];

/** Planned kcal, protein, carbs and fat against target (PLN-05). */
export function DayBars({ totals, targets }: { totals: PlanMacros; targets: PlanMacros }) {
  return (
    <div className="grid gap-[9px]">
      {BAR_ROWS.map((row) => (
        <div key={row.key}>
          <div className="mb-[5px] flex items-baseline justify-between gap-3 text-[13px]">
            <span className="font-bold text-ink">{row.label}</span>
            <span className="text-ink-muted">
              <b className="font-bold text-ink">
                {Math.round(totals[row.key]).toLocaleString()}
                {row.unit}
              </b>{" "}
              of {targets[row.key].toLocaleString()}
              {row.unit}
            </span>
          </div>
          <MacroMeter macro={row.key} ratio={targets[row.key] > 0 ? totals[row.key] / targets[row.key] : 0} size="md" />
        </div>
      ))}
    </div>
  );
}

/** The desktop board's compact K / P / C / F bars. */
export function MiniBars({ day, targets }: { day: PlanDay; targets: PlanMacros }) {
  const totals = plannedMacros(day.meals);
  return (
    <div
      className="grid gap-[5px] rounded-inner border border-hairline bg-surface p-2.5"
      role="img"
      aria-label={`${day.label} planned: ${totals.calories.toLocaleString()} kcal, ${totals.protein}g protein, ${totals.carbs}g carbs, ${totals.fat}g fat`}
    >
      {BAR_ROWS.map((row) => (
        <div key={row.key} className="grid grid-cols-[12px_minmax(0,1fr)_40px] items-center gap-1.5 text-[11px] font-bold text-ink-muted">
          <span>{row.short}</span>
          <MacroMeter macro={row.key} ratio={targets[row.key] > 0 ? totals[row.key] / targets[row.key] : 0} />
          <em className="text-right not-italic text-ink">
            {Math.round(totals[row.key]).toLocaleString()}
            {row.unit}
          </em>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------- meal row -- */

/**
 * One meal on the day (PLN-01): plate, slot, serif title, kcal, protein and
 * time. The row opens the recipe; the round button swaps a planned meal, and
 * an open slot gets Fill.
 */
export function MealRow({
  meal,
  dayLabel,
  rowKey,
  past,
  flash,
  loggedCalories,
  onOpen,
  onSwap,
  onFill,
}: {
  meal: PlannedMeal;
  dayLabel: string;
  rowKey: string;
  past?: boolean;
  flash?: boolean;
  /** Today's logged kcal for this slot, when the day log is known. */
  loggedCalories?: number | null;
  onOpen?: () => void;
  onSwap: () => void;
  onFill: () => void;
}) {
  const open = meal.status === "open";
  const logged = meal.status === "logged";
  return (
    <li
      className={cn(
        "relative flex min-w-0 scroll-my-24 items-center gap-2.5 py-2.5 pr-3 pl-2.5 transition-colors duration-700 min-[400px]:gap-3",
        flash && "bg-mint-block",
      )}
      data-flash={flash ? "" : undefined}
      data-plan-row={rowKey}
    >
      <div
        className={cn(
          "relative size-16 shrink-0 overflow-hidden rounded-inner min-[400px]:size-[72px]",
          open ? "border-[1.5px] border-dashed border-primary-200" : "bg-page",
        )}
      >
        {!open && mealPlate(meal)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[.14em] text-primary-700 uppercase">
          {meal.slot}
          {logged && <DoneDot />}
          {open && <span className="tracking-normal normal-case font-semibold text-ink-muted">· Open</span>}
        </p>
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              "mt-[3px] text-left font-heading text-[18px] leading-[1.2] font-medium break-words after:absolute after:inset-0 after:content-[''] focus-visible:outline-none",
              open ? "text-ink-muted" : "text-ink",
            )}
          >
            <span className="sr-only">Open recipe: </span>
            {meal.title}
          </button>
        ) : (
          <p className={cn("mt-[3px] font-heading text-[18px] leading-[1.2] font-medium break-words", open ? "text-ink-muted" : "text-ink")}>
            {meal.title}
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap gap-1">
          {open && <Tag variant="neutral">Suggested</Tag>}
          <Tag variant="default">
            {logged && "Planned "}
            {meal.calories.toLocaleString()} kcal
          </Tag>
          {logged && loggedCalories != null && <Tag variant="neutral">Logged {loggedCalories.toLocaleString()} kcal</Tag>}
          <Tag variant="info">{meal.protein}g P</Tag>
          {!open && <Tag variant="neutral">{meal.prep}</Tag>}
        </div>
      </div>
      {past && !logged ? (
        <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-ink-muted" />
      ) : open ? (
        <Button variant="secondary" size="sm" className="relative z-10 shrink-0 px-3.5" onClick={onFill} aria-label={`Fill ${dayLabel} ${meal.slot.toLowerCase()} with ${meal.title}`}>
          <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
          Fill
        </Button>
      ) : logged ? (
        <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-ink-muted" />
      ) : (
        <Button
          variant="secondary"
          size="icon"
          className="relative z-10 size-11 shrink-0"
          onClick={onSwap}
          aria-label={`Swap ${dayLabel} ${meal.slot.toLowerCase()}`}
          aria-haspopup="dialog"
        >
          <RefreshCcw aria-hidden="true" className="size-[17px]" strokeWidth={2} />
        </Button>
      )}
    </li>
  );
}

/* ----------------------------------------------------------- board card -- */

export function BoardCard({
  meal,
  dayLabel,
  rowKey,
  past,
  flash,
  loggedCalories,
  onOpen,
  onSwap,
  onFill,
}: {
  meal: PlannedMeal;
  dayLabel: string;
  rowKey: string;
  past?: boolean;
  flash?: boolean;
  /** Today's logged kcal for this slot, when the day log is known. */
  loggedCalories?: number | null;
  onOpen?: () => void;
  onSwap: () => void;
  onFill: () => void;
}) {
  const open = meal.status === "open";
  const logged = meal.status === "logged";
  return (
    <div
      className={cn(
        "group relative scroll-my-24 overflow-hidden rounded-inner transition-colors duration-700",
        open ? "border-[1.5px] border-dashed border-primary-200" : "border border-hairline bg-surface",
        flash && "bg-mint-block",
      )}
      data-flash={flash ? "" : undefined}
      data-plan-row={rowKey}
    >
      {!open && (
        <div className="relative h-[74px] bg-page">
          {mealPlate(meal)}
          {!logged && !past && (
            <Button
              variant="secondary"
              size="icon"
              className="absolute top-1.5 right-1.5 z-10 size-8 min-h-0"
              onClick={onSwap}
              aria-label={`Swap ${dayLabel} ${meal.slot.toLowerCase()}`}
              aria-haspopup="dialog"
            >
              <RefreshCcw aria-hidden="true" className="size-3.5" strokeWidth={2} />
            </Button>
          )}
        </div>
      )}
      <div className="px-2.5 pt-2 pb-2.5">
        <p className="flex items-center justify-between text-[11px] font-bold tracking-[.12em] text-primary-700 uppercase">
          <span>{meal.slot}</span>
          {logged && <DoneDot />}
        </p>
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            className={cn(
              "mt-[3px] text-left font-heading text-[16px] leading-[1.2] font-medium break-words after:absolute after:inset-0 after:content-['']",
              open ? "text-ink-muted" : "text-ink",
            )}
          >
            <span className="sr-only">Open recipe: </span>
            {meal.title}
          </button>
        ) : (
          <p className={cn("mt-[3px] font-heading text-[16px] leading-[1.2] font-medium", open ? "text-ink-muted" : "text-ink")}>{meal.title}</p>
        )}
        <p className="mt-1 text-xs text-ink-muted">
          {open ? (
            <>Suggested · {meal.calories.toLocaleString()} kcal</>
          ) : (
            <>
              <span className="whitespace-nowrap">{logged && "Planned "}<b className="font-bold text-ink">{meal.calories.toLocaleString()}</b> kcal</span> ·{" "}
              <span className="whitespace-nowrap"><b className="font-bold text-ink">{meal.protein}g</b> P</span>
              {logged && loggedCalories != null && (
                <span className="block whitespace-nowrap">Logged <b className="font-bold text-ink">{loggedCalories.toLocaleString()}</b> kcal</span>
              )}
            </>
          )}
        </p>
        {open && !past && (
          <Button
            variant="secondary"
            size="sm"
            className="relative z-10 mt-2 w-full"
            onClick={onFill}
            aria-label={`Fill ${dayLabel} ${meal.slot.toLowerCase()} with ${meal.title}`}
          >
            <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
            Fill
          </Button>
        )}
      </div>
    </div>
  );
}

/** A day with no plan yet: Plan Fri, Add day. */
export function EmptyDay({
  label,
  onAdd,
  busy,
  past,
  className,
}: {
  label: string;
  onAdd: () => void;
  busy?: boolean;
  past?: boolean;
  className?: string;
}) {
  if (past) {
    return (
      <div className={cn("flex items-center justify-center rounded-inner border-[1.5px] border-dashed border-hairline px-2.5 py-4 text-center text-[13px] text-ink-muted", className)}>
        Not planned
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-inner border-[1.5px] border-dashed border-primary-200 px-2.5 py-4 text-center text-[13px] text-ink-muted",
        className,
      )}
    >
      <CalendarPlus aria-hidden="true" className="size-5 text-primary-700" strokeWidth={2} />
      <span>Plan {label}</span>
      <Button variant="secondary" size="sm" className="px-3 whitespace-nowrap" onClick={onAdd} disabled={busy} aria-label={`Add ${label} to the plan`}>
        <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
        Add day
      </Button>
    </div>
  );
}
