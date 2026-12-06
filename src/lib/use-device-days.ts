"use client";

import { useEffect, useState } from "react";
import { sumMeals } from "@/lib/fuelwell-data";
import { loadRecentDays } from "@/lib/use-day-log";
import type { AccountDay } from "@/lib/progress-view";

/**
 * Past days this device logged in preview, as plain day totals. Read only for
 * a new preview user, who has no sample history (lead decision A).
 */
export function useDeviceDays(enabled: boolean, count: number, today: string): AccountDay[] {
  const [state, setState] = useState<{ key: string; days: AccountDay[] }>({ key: "", days: [] });
  const key = `${enabled}:${count}:${today}`;
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void loadRecentDays(count).then((days) => {
      if (cancelled) return;
      setState({
        key,
        days: days.slice(1).map((day) => ({ date: day.date, ...sumMeals(day.meals), mealCount: day.meals.length })),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, count, key]);
  return state.key === key ? state.days : [];
}
