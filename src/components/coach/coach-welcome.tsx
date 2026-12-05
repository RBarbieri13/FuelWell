"use client";

import Link from "next/link";
import { ArrowRight, BarChart3, Camera, ClipboardList, Dumbbell, ScanText, ShieldCheck, ShoppingBasket, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MealType } from "@/lib/fuelwell-data";

export type WelcomeDay = {
  /** Null until the goal plan has loaded; nothing shows a target before then. */
  left: { calories: number; protein: number } | null;
  targets: { calories: number; protein: number } | null;
  nextMeal: MealType | null;
  mealCount: number;
  workoutCount: number;
  groceryToBuy: number | null;
};

const fmt = (n: number) => Math.round(n).toLocaleString();

export function welcomeStatement(day: WelcomeDay) {
  const meal = day.nextMeal;
  const left = day.left?.calories;
  if (left === undefined || !meal) return "Ask for the next useful move.";
  if (left <= 0) return "You have reached today's calories.";
  if (meal === "snack") return left >= 250 ? "You have room for a snack." : "A light snack still fits.";
  if (left >= 500) return `You have room for a full ${meal}.`;
  return `A lighter ${meal} fits what is left.`;
}

const TILE_CLASS =
  "fw-press flex h-full min-h-[4.25rem] w-full items-center gap-2.5 rounded-card border border-hairline bg-surface px-3 py-2.5 text-left shadow-e2 transition-colors hover:border-primary-200 max-[359px]:flex-col max-[359px]:items-start";

/** COA-01: today's real numbers, then six intent tiles. One mint block on the screen. */
export function CoachWelcome({
  day,
  onSend,
  onLogMeal,
}: {
  day: WelcomeDay;
  onSend: (text: string) => void;
  onLogMeal: () => void;
}) {
  const meal = day.nextMeal;
  const tiles: Array<{ icon: LucideIcon; title: string; detail: string } & ({ onClick: () => void; href?: never } | { href: string; onClick?: never })> = [
    { icon: Camera, title: "Log a meal", detail: "Photo or words", onClick: onLogMeal },
    {
      icon: ScanText,
      title: "Scan a menu",
      detail: day.left ? `Picks for ${fmt(Math.max(0, day.left.calories))} kcal` : "Picks for what is left",
      href: "/app/coach/menu-review",
    },
    {
      icon: ClipboardList,
      title: "Recap today",
      detail: day.mealCount === 0 ? "Nothing logged yet" : `${day.mealCount} ${day.mealCount === 1 ? "meal" : "meals"} so far`,
      onClick: () => onSend("Give me my daily recap"),
    },
    {
      icon: Dumbbell,
      title: "Plan a workout",
      detail: day.workoutCount === 0 ? "None logged today" : `${day.workoutCount} logged today`,
      onClick: () => onSend("Plan a 30 min workout for today"),
    },
    {
      icon: ShoppingBasket,
      title: "Fill groceries",
      detail: day.groceryToBuy === null ? "From your plan" : day.groceryToBuy === 0 ? "List is empty" : `${day.groceryToBuy} to buy`,
      onClick: () => onSend("Fill my grocery list for the next few days"),
    },
    {
      icon: BarChart3,
      title: "My targets",
      detail: day.targets ? `${fmt(day.targets.calories)} kcal a day` : "Calories and macros",
      onClick: () => onSend("Explain my daily targets"),
    },
  ];

  return (
    <div className="space-y-3">
      <section className="rounded-card border border-mint-line bg-mint-block p-4 md:p-[18px]" aria-labelledby="coach-welcome-title">
        <p className="type-eyebrow text-primary-700">
          Right now{meal ? ` · ${meal} is next` : ""}
        </p>
        <h2 id="coach-welcome-title" className="mt-1 type-statement text-[22px] leading-[1.2] text-ink">
          {welcomeStatement(day)}
        </h2>
        {day.left && day.targets && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <LeftMeter label="Calories" left={day.left.calories} target={day.targets.calories} unit="" color="var(--color-primary-500)" />
            <LeftMeter label="Protein" left={day.left.protein} target={day.targets.protein} unit="g" color="var(--color-macro-protein)" />
          </div>
        )}
        <Button className="mt-4 w-full" onClick={() => onSend(meal ? `Plan my ${meal}` : "What should I do right now?")}>
          {meal ? `Plan my ${meal}` : "Ask for today's plan"}
          <ArrowRight className="size-4 shrink-0" strokeWidth={2.4} aria-hidden="true" />
        </Button>
      </section>

      <h2 className="sr-only">Start with a useful question</h2>
      <ul className="grid grid-cols-2 gap-2">
        {tiles.map((tile) => (
          <li key={tile.title} className="min-w-0">
            {tile.href ? (
              <Link href={tile.href} className={TILE_CLASS}>
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong">
                  <tile.icon className="size-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold leading-tight text-ink">{tile.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">{tile.detail}</span>
                </span>
              </Link>
            ) : (
              <button type="button" onClick={tile.onClick} className={TILE_CLASS}>
                <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline-strong">
                  <tile.icon className="size-4" strokeWidth={2} />
                </span>
                <span className="min-w-0">
                  <span className="block text-[15px] font-bold leading-tight text-ink">{tile.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">{tile.detail}</span>
                </span>
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="flex items-center justify-center gap-1.5 text-[13px] text-ink-muted">
        <ShieldCheck className="size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
        Coach changes nothing until you tap Yes.
      </p>
    </div>
  );
}

function LeftMeter({ label, left, target, unit, color }: { label: string; left: number; target: number; unit: string; color: string }) {
  const eaten = Math.max(0, target - left);
  const pct = target > 0 ? Math.min(100, (eaten / target) * 100) : 0;
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[13px]">
        <span className="font-semibold text-neutral-600">{label}</span>
        <span className="text-ink-muted">
          <b className="font-bold text-ink">{fmt(Math.max(0, left))}{unit}</b> left
        </span>
      </div>
      <div
        role="meter"
        aria-label={`${label} eaten`}
        aria-valuemin={0}
        aria-valuemax={Math.round(target)}
        aria-valuenow={Math.round(eaten)}
        className="mt-1.5 h-2 overflow-hidden rounded-full bg-track"
      >
        <span className="block h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
