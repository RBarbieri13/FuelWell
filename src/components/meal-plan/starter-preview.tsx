"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Plus } from "lucide-react";
import { MintBlock } from "@/components/ui/mint-block";
import { Button } from "@/components/ui/button";
import { Tag } from "@/components/ui/badge";
import { buildStarterDays, PLAN_SLOTS } from "@/lib/use-meal-plan";
import { isPlanned } from "@/lib/meal-plan-logic";
import { mealPlate } from "./plan-bits";

/** The starter week as small plates before anything is written (PLN-07). */
export function StarterPreview({
  onStart,
  busy,
  note,
}: {
  onStart: () => void;
  busy: boolean;
  note?: string;
}) {
  const [days] = useState(() => buildStarterDays());
  const meals = days.flatMap((day) => day.meals);
  const planned = meals.filter(isPlanned);
  const open = meals.length - planned.length;
  const avgKcal = Math.round(planned.reduce((sum, meal) => sum + meal.calories, 0) / Math.max(days.length, 1) / 10) * 10;
  const avgProtein = Math.round(planned.reduce((sum, meal) => sum + meal.protein, 0) / Math.max(days.length, 1));

  return (
    <MintBlock
      as="section"
      eyebrow="Your week is empty"
      statement={
        days.length === 1
          ? "Start with a plan for today, then swap what you do not want."
          : `Start with a plan for ${days[0].label} ${days.length === 2 ? "and" : "to"} ${days.at(-1)?.label}, then swap what you do not want.`
      }
      statementClassName="text-[22px]"
      className="md:max-w-xl lg:max-w-none"
      aria-label="Starter plan"
    >
      <div className="lg:mt-3.5 lg:grid lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start lg:gap-6">
      <div className="mt-3.5 rounded-card bg-surface p-2.5 lg:order-2 lg:mt-0" role="img" aria-label={`${planned.length} meals across ${days.length} days, ${open} open slots`}>
        <div
          className="mx-auto grid gap-1.5 [&_.fill-mint-block]:fill-white"
          style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))`, maxWidth: `${Math.max(days.length * 92, 200)}px` }}
        >
          {days.map((day) => (
            <span key={day.id} className="pb-0.5 text-center text-[13px] font-semibold text-ink-muted">
              {day.label}
            </span>
          ))}
          {PLAN_SLOTS.flatMap((slot) =>
            days.map((day) => {
              const meal = day.meals.find((candidate) => candidate.slot === slot);
              const filled = meal && isPlanned(meal);
              return (
                <span
                  key={`${day.id}-${slot}`}
                  className={
                    filled
                      ? "relative aspect-[3/2] overflow-hidden rounded-[10px] border border-hairline bg-white"
                      : "aspect-[3/2] rounded-[10px] border-[1.5px] border-dashed border-primary-200"
                  }
                >
                  {filled && mealPlate(meal)}
                </span>
              );
            }),
          )}
        </div>
      </div>
      <div className="lg:order-1">
      <div className="mt-3 flex flex-wrap gap-1.5 lg:mt-0">
        <Tag variant="neutral" className="bg-surface/70">
          {planned.length} meals · {open} open {open === 1 ? "slot" : "slots"}
        </Tag>
        <Tag variant="default" className="bg-surface/70">About {avgKcal.toLocaleString()} kcal a day</Tag>
        <Tag variant="info">About {avgProtein}g P</Tag>
      </div>
      {days.length <= 2 && (
        <p className="mt-3 text-sm text-ink-muted">This week has {days.length === 1 ? "one day" : "two days"} left. Next week can be planned from Monday.</p>
      )}
      {note && (
        <p className="mt-3 rounded-inner border border-rose-100 bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">
          {note}
        </p>
      )}
      <Button size="lg" className="mt-4 w-full" disabled={busy} loading={busy} onClick={onStart}>
        {!busy && <Plus aria-hidden="true" className="size-4" strokeWidth={2.4} />}
        Start this week
      </Button>
      <Link
        href="/app/recipes"
        className="mt-1 flex min-h-11 items-center justify-center gap-2 text-[15px] font-bold text-primary-700 hover:text-primary-800"
      >
        <BookOpen aria-hidden="true" className="size-4" strokeWidth={2.2} />
        Pick recipes myself
      </Link>
      </div>
      </div>
    </MintBlock>
  );
}
