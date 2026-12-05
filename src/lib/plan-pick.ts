import { PLAN_SLOTS } from "@/lib/use-meal-plan";
import type { PlannedMeal, PlanSlot } from "@/lib/meal-plan-types";

/** A plan slot being filled from the recipe library (lead decision D). */
export type PlanPick = { iso: string; slot: PlanSlot };

export type PendingPlanUndo = PlanPick & { dayId: string; previous: PlannedMeal | null; message: string };

const PENDING_KEY = "fuelwell-plan-pick-undo-v1";

export function planPickHref({ iso, slot }: PlanPick) {
  const params = new URLSearchParams({ meal: slot, planDay: iso, planSlot: slot });
  return `/app/recipes?${params.toString()}`;
}

export function readPlanPick(search: string): PlanPick | null {
  const params = new URLSearchParams(search);
  const iso = params.get("planDay");
  const slot = params.get("planSlot");
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  if (!slot || !(PLAN_SLOTS as string[]).includes(slot)) return null;
  return { iso, slot: slot as PlanSlot };
}

export function savePendingPlanUndo(entry: PendingPlanUndo) {
  try {
    window.sessionStorage.setItem(PENDING_KEY, JSON.stringify(entry));
  } catch {
    // Without session storage the slot is still filled; only the Undo toast is lost.
  }
}

export function takePendingPlanUndo(): PendingPlanUndo | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(PENDING_KEY);
    const parsed = JSON.parse(raw) as PendingPlanUndo;
    return parsed && typeof parsed.dayId === "string" && typeof parsed.message === "string" ? parsed : null;
  } catch {
    return null;
  }
}
