"use client";

import { Check, Lock } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { MACRO_META, type MacroKey } from "./macro-stacked-bars";

const SERIES_ORDER: MacroKey[] = ["calories", "protein", "carbs", "fat"];

/**
 * Series visibility toggles, drawn as a segmented control. Unlike a view
 * switch, several series can be on at once, so each segment is its own
 * aria-pressed toggle. "On" never relies on colour alone: the segment lifts
 * onto white, the swatch fills and carries a check, and the sr-only suffix
 * says it in words.
 */
export function SeriesToggle({
  active,
  onToggle,
}: {
  active: MacroKey[];
  onToggle: (key: MacroKey) => void;
}) {
  return (
    <div
      className="grid grid-cols-2 gap-1 rounded-card bg-track p-1 sm:grid-cols-4 sm:rounded-full"
      role="group"
      aria-label="Chart series"
    >
      {SERIES_ORDER.map((key) => {
        const meta = MACRO_META[key];
        const isOn = active.includes(key);
        const isLast = isOn && active.length === 1;

        return (
          <button
            key={key}
            type="button"
            aria-pressed={isOn}
            disabled={isLast}
            onClick={() => onToggle(key)}
            title={
              isLast
                ? "Keep at least one series visible"
                : isOn
                  ? `Hide ${meta.label.toLowerCase()}`
                  : `Show ${meta.label.toLowerCase()}`
            }
            className={cn(
              // Drawn at 38px; the ::after stretches the hit area to 46px.
              "fw-press relative inline-flex h-[38px] min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-bold leading-none transition-colors after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
              isOn ? "bg-surface text-primary-950 shadow-segment" : "text-ink-muted hover:text-ink",
              // Disabled here means "already the only series" — dimming it
              // would read as broken, so it keeps full contrast and explains
              // itself with the padlock instead.
              isLast ? "cursor-not-allowed" : "cursor-pointer"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "flex size-3.5 shrink-0 items-center justify-center rounded-full transition-colors duration-150",
                isOn ? meta.swatchClass : cn("ring-2 ring-inset", meta.ringClass)
              )}
            >
              {isOn ? <Check className="size-2.5 text-white" strokeWidth={3.5} /> : null}
            </span>
            <span className="truncate">{meta.label}</span>
            {/* State is carried by the fill, the check and the raised segment —
                this makes it carried by words too. */}
            <span className="sr-only">{isOn ? " — shown" : " — hidden"}</span>
            {isLast ? (
              <Lock className="size-3 shrink-0 text-ink-muted" strokeWidth={2.5} aria-hidden="true" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
