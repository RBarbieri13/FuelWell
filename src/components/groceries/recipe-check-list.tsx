"use client";

import { useId } from "react";
import { Check } from "@/components/ui/check";

/** Recipe filter as check rows with item counts (PLN-09). */
export function RecipeCheckList({
  options,
  selected,
  onChange,
}: {
  options: { source: string; count: number }[];
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  const base = useId();
  return (
    <ul aria-label="Recipe" className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface">
      {options.map((option, index) => {
        const on = selected.includes(option.source);
        const id = `${base}-${index}`;
        const toggle = () => onChange(on ? selected.filter((value) => value !== option.source) : [...selected, option.source]);
        return (
          <li key={option.source} className="flex min-h-14 items-center gap-3 px-3">
            <span className="flex size-11 shrink-0 items-center justify-center">
              <Check checked={on} onCheckedChange={toggle} aria-labelledby={id} />
            </span>
            <span id={id} onClick={toggle} className="min-w-0 flex-1 cursor-pointer break-words text-[15px] font-semibold text-ink">
              {option.source}
            </span>
            <span className="shrink-0 text-[13px] font-bold text-ink-muted">
              {option.count} {option.count === 1 ? "item" : "items"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
