import type { UnitSystem } from "@/components/settings/use-units";

const GRAMS_PER = { lb: 453.592, oz: 28.3495, g: 1, kg: 1000 } as const;
type WeightUnit = keyof typeof GRAMS_PER;

const WEIGHT = /^(\d+(?:\.\d+)?)\s*(lbs?|oz|g|kg)$/i;

function trimmed(value: number) {
  return String(Math.round(value * 10) / 10);
}

/**
 * A grocery amount in the member's unit (re-audit B25). Only a plain weight
 * ("1.5 lb", "500 g") converts; counts, cups and anything typed with words stay
 * as written.
 */
export function groceryAmountIn(amount: string, system: UnitSystem): string {
  const match = amount.trim().match(WEIGHT);
  if (!match) return amount;
  const unit = match[2].toLowerCase().replace(/^lbs$/, "lb") as WeightUnit;
  const metricUnit = unit === "g" || unit === "kg";
  if (metricUnit === (system === "metric")) return amount;
  const grams = Number(match[1]) * GRAMS_PER[unit];
  if (system === "metric") {
    if (grams >= 1000) return `${trimmed(grams / 1000)} kg`;
    return `${grams >= 100 ? Math.round(grams / 10) * 10 : Math.round(grams)} g`;
  }
  const ounces = grams / GRAMS_PER.oz;
  return ounces >= 16 ? `${trimmed(ounces / 16)} lb` : `${Math.round(ounces)} oz`;
}
