"use client";

import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/utils/cn";
import { DIET_FILTERS, type DietFilter } from "@/lib/use-preferences";

/**
 * Row of diet filter chips (high-protein / low-carb / low-fat / vegan).
 * Controlled: parent owns the active set and toggles. Pairs with
 * filterFoods() from the food database and the recipe filter.
 *
 * Filter chips (README 8.3): a selected chip flips to the dark primary-950
 * fill, which reads as "on" without a glyph, and matches the preference row
 * it sits above so the two read as one control group.
 */
export function DietFilterChips({
  active,
  onToggle,
  className,
}: {
  active: DietFilter[];
  onToggle: (id: DietFilter) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {DIET_FILTERS.map((filter) => {
        const isOn = active.includes(filter.id);
        return (
          <Chip
            key={filter.id}
            kind="filter"
            selected={isOn}
            onClick={() => onToggle(filter.id)}
            title={
              isOn
                ? `${filter.label} filter on — tap to remove`
                : `Filter results to ${filter.label.toLowerCase()} foods`
            }
          >
            {filter.label}
          </Chip>
        );
      })}
    </div>
  );
}
