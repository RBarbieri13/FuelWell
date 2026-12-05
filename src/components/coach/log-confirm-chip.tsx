"use client";

/**
 * LogConfirmChip — the tap-to-confirm card the coach renders after parsing a
 * "log ..." message. Meals confirm into useDayLog; workouts acknowledge in
 * session only (no workout store exists yet).
 */

import { Check, Dumbbell, UtensilsCrossed, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import type { LogIntent } from "./coach-logging";

type LogConfirmChipProps = {
  intent: LogIntent;
  status: "pending" | "confirmed" | "dismissed";
  onConfirm: () => void;
  onDismiss: () => void;
};

/**
 * The macro swatches reuse the same three roles the rest of the app charts
 * macros with, so a protein number is the same blue here as on the dashboard.
 */
const MACRO_ROWS = [
  { key: "protein", label: "Protein", swatch: "var(--color-macro-protein)" },
  { key: "carbs", label: "Carbs", swatch: "var(--color-macro-carbs)" },
  { key: "fat", label: "Fat", swatch: "var(--color-macro-fat)" },
] as const;

export function LogConfirmChip({
  intent,
  status,
  onConfirm,
  onDismiss,
}: LogConfirmChipProps) {
  const isMeal = intent.kind === "meal";
  const isConfirmed = status === "confirmed";
  const isDismissed = status === "dismissed";
  const Icon = isConfirmed ? Check : isMeal ? UtensilsCrossed : Dumbbell;

  return (
    <div
      className={cn(
        // Nested inside a message bubble, so this keeps an edge but no second
        // drop shadow. Pending wears the coral confirm edge; confirmed becomes
        // the mint receipt.
        "mt-3 rounded-card border p-3.5 transition-colors duration-200 ease-out-soft",
        isConfirmed
          ? "border-mint-line bg-mint-block"
          : isDismissed
            ? // Settled-and-declined used to be a blanket 70% opacity, which
              // dragged the numbers under the contrast floor. It now steps down
              // in colour instead, so the record stays readable.
              "border-hairline bg-page"
            : "border-accent-200 bg-surface"
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ease-out-soft",
            isConfirmed
              ? "bg-primary-700 text-white"
              : isDismissed
                ? "text-ink-muted"
                : "text-primary-700"
          )}
        >
          <Icon className={isConfirmed ? "size-4" : "size-5"} strokeWidth={isConfirmed ? 3 : 2} />
        </span>
        <div className="min-w-0 flex-1">
          {intent.kind === "meal" ? (
            <>
              <p className={cn("type-eyebrow", status === "pending" ? "text-accent-700" : "text-ink-muted")}>
                Confirm {intent.mealType}
              </p>
              {/* Hairline rules between rows give the kcal column something to
                  track against once a meal runs to four or five items. */}
              <ul className="mt-2 divide-y divide-hairline-soft">
                {intent.foods.map((f) => (
                  <li
                    key={f.food.id}
                    className="flex items-baseline justify-between gap-2 py-1 text-sm first:pt-0 last:pb-0"
                  >
                    <span className="min-w-0 truncate font-semibold text-ink">
                      {f.quantity !== 1 ? <span>{f.quantity}x </span> : ""}
                      {f.food.name}
                      <span className="ml-1 font-normal text-ink-muted">
                        {f.amount}
                        {f.food.servingUnit}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold text-ink-muted">
                      {f.macros.kcal} kcal
                    </span>
                  </li>
                ))}
              </ul>
              {/* Totals get their own sunken well and aligned columns so the
                  numbers being confirmed are scannable, not a run-on line. */}
              <div className="mt-2.5 rounded-inner bg-page px-3 py-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-muted">Total</span>
                  <span className="text-sm font-bold text-ink">
                    {totalMacro(intent.foods, "kcal")} kcal
                  </span>
                </div>
                <dl className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                  {MACRO_ROWS.map((row) => (
                    <div key={row.key} className="flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: row.swatch }}
                      />
                      <dt className="text-xs text-ink-muted">{row.label}</dt>
                      <dd className="text-xs font-bold text-ink">
                        {totalMacro(intent.foods, row.key)}g
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </>
          ) : (
            <>
              <p className={cn("type-eyebrow", status === "pending" ? "text-accent-700" : "text-ink-muted")}>
                Confirm workout
              </p>
              <p className="mt-1.5 text-sm font-bold text-ink">{intent.label}</p>
              <p className="mt-1 text-xs leading-normal text-ink-muted">
                Logged for this session — a saved workout history is coming
                soon.
              </p>
            </>
          )}

          {status === "pending" ? (
            // Two equal buttons, primary then secondary (README 8.9).
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button onClick={onConfirm}>
                <Check aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
                Confirm
              </Button>
              <Button variant="secondary" onClick={onDismiss}>
                <X aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
                Not now
              </Button>
            </div>
          ) : (
            <div className="mt-2.5" role="status">
              <Badge dot size="sm" variant={isConfirmed ? "success" : "neutral"}>
                {isConfirmed ? "Added" : "Dismissed"}
              </Badge>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function totalMacro(
  foods: Extract<LogIntent, { kind: "meal" }>["foods"],
  key: "kcal" | "protein" | "carbs" | "fat",
): number {
  return foods.reduce((sum, f) => sum + f.macros[key], 0);
}
