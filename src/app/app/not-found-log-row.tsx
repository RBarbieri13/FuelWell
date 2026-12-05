"use client";

import { useSyncExternalStore } from "react";
import { UtensilsCrossed } from "lucide-react";
import { NavRow } from "@/components/layout/nav-row";
import { nextOpenMeal } from "@/lib/next-open-meal";
import { useDayLog } from "@/lib/use-day-log";

const MEAL_NAME = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "A snack" } as const;

function noopSubscribe() {
  return () => {};
}

/** Same lead meal as Quick log, so a dead link still offers the likely next log. */
export function LogMealRow() {
  const { meals } = useDayLog();
  // The clock and the day log are the device's, so the lead meal is read
  // after hydration; the server renders the plain row.
  const mounted = useSyncExternalStore(noopSubscribe, () => true, () => false);
  if (!mounted) return <NavRow icon={UtensilsCrossed} label="Log a meal" meta="Search or scan a food" href="/app/log" />;
  const meal = nextOpenMeal(meals.map((record) => record.mealType), new Date());
  return (
    <NavRow
      icon={UtensilsCrossed}
      label="Log a meal"
      meta={`${MEAL_NAME[meal]} is next`}
      href={`/app/log?meal=${meal}`}
    />
  );
}
