import { LB_PER_KG, type WeightUnit } from "@/lib/progress-view";

/** A weight stored in kg, in the member's unit to one decimal: "81.6 kg" or "180.0 lb". */
export function kgWeightLabel(weightKg: number, unit: WeightUnit) {
  return `${kgIn(unit, weightKg).toFixed(1)} ${unit}`;
}

export function kgIn(unit: WeightUnit, weightKg: number) {
  return unit === "kg" ? weightKg : weightKg * LB_PER_KG;
}

/**
 * A logged body weight. The figure the member typed wins when it is already in their unit,
 * so 180 lb comes back as 180.0 lb, not a kg round trip's 179.9.
 */
export function loggedWeightLabel(
  logged: { value: number; unit?: string; displayValue?: string },
  unit: WeightUnit,
) {
  const typed = /^\s*(\d+(?:\.\d+)?)\s*(kg|lb)\s*$/i.exec(logged.displayValue ?? "");
  if (typed && typed[2].toLowerCase() === unit) return `${Number(typed[1]).toFixed(1)} ${unit}`;
  const valueUnit = logged.unit === "kg" ? "kg" : "lb";
  if (valueUnit === unit) return `${logged.value.toFixed(1)} ${unit}`;
  const converted = unit === "kg" ? logged.value / LB_PER_KG : logged.value * LB_PER_KG;
  return `${converted.toFixed(1)} ${unit}`;
}
