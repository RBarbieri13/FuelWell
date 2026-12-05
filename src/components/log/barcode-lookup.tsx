"use client";

import { useId, useState } from "react";
import { AlertCircle, Barcode, PackageSearch, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import type { FoodItem } from "@/lib/food-database";

/** Macro roles carry the same tone as the totals panel and portion picker. */
const RESULT_MACROS: { key: "protein" | "carbs" | "fat"; label: string }[] = [
  { key: "protein", label: "protein" },
  { key: "carbs", label: "carbs" },
  { key: "fat", label: "fat" },
];

type BarcodeResponse =
  | {
      found: true;
      barcode: string;
      provider: string;
      verified: boolean;
      food: FoodItem;
      sourceNote: string;
    }
  | { found: false; barcode: string; message: string };

export function BarcodeLookup({ onSelect }: { onSelect: (food: FoodItem) => void }) {
  const barcodeHintId = useId();
  const [barcode, setBarcode] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BarcodeResponse | null>(null);
  const [error, setError] = useState("");
  const tooShort = barcode.trim().length < 8;

  async function lookup() {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch(`/api/food/barcode?barcode=${encodeURIComponent(barcode)}`);
      const data = (await res.json()) as BarcodeResponse | { error?: string };
      if (!res.ok && "error" in data) {
        setError(data.error ?? "Barcode lookup failed.");
      } else {
        setResult(data as BarcodeResponse);
      }
    } catch {
      setError("Barcode lookup is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-3">
      {/* Empty-with-action panel (README 8.12) on white rather than mint: the
          mint block on this screen is the "Add to Today's Plate" step. */}
      <div className="flex flex-col items-center gap-2.5 rounded-card border-[1.5px] border-dashed border-primary-200 bg-surface px-5 py-[26px] text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline">
          <Barcode aria-hidden="true" className="size-[22px]" strokeWidth={2} />
        </span>
        <h2 className="type-card-title text-[20px] text-ink">Barcode lookup</h2>
        <p className="max-w-sm text-sm leading-normal text-ink-muted">
          Try a FuelWell sample barcode, then review its portion.
        </p>

        <div className="mt-1.5 flex w-full max-w-md flex-col gap-2 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Barcode
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 size-[17px] -translate-y-1/2 text-ink-muted"
              strokeWidth={2}
            />
            <input
              inputMode="numeric"
              value={barcode}
              onChange={(event) => setBarcode(event.target.value)}
              placeholder="Try 000000000104"
              aria-label="Barcode number"
              aria-describedby={barcodeHintId}
              className="h-12 w-full min-w-0 rounded-full bg-surface pl-11 pr-4 text-left text-base text-ink ring-1 ring-inset ring-hairline-strong transition-shadow placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <Button
            onClick={lookup}
            loading={loading}
            disabled={tooShort}
            className="h-12 shrink-0"
          >
            <Search className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
            Look up
          </Button>
        </div>

        {/* A disabled button with no stated reason reads as broken. */}
        <p
          id={barcodeHintId}
          className={cn(
            "text-xs leading-5",
            tooShort && barcode.trim().length > 0
              ? "font-semibold text-accent-700"
              : "text-ink-muted"
          )}
        >
          Barcodes are at least 8 digits.{" "}
          {barcode.trim().length > 0 && (
            <span>
              {barcode.trim().length} entered.
            </span>
          )}
        </p>
      </div>

      {loading && (
        // Placeholder matches the result panel's shape so the answer fills in
        // rather than pushing the card open.
        <div
          className="space-y-2 rounded-card border border-hairline bg-surface p-4 shadow-e2"
          role="status"
          aria-label="Looking up barcode"
        >
          <Skeleton className="h-6 w-52 max-w-full rounded-full" />
          <Skeleton className="h-5 w-40 max-w-full rounded-full" />
          <Skeleton className="h-4 w-64 max-w-full rounded-full" />
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm leading-5 text-accent-700"
        >
          <AlertCircle
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={2}
            aria-hidden="true"
          />
          {error}
        </p>
      )}

      {result?.found === false && (
        <EmptyState
          size="inline"
          icon={PackageSearch}
          title="No catalog match."
          description={result.message}
        />
      )}

      {result?.found === true && (
        <Card padding="sm">
          <Badge variant="default">
            <Barcode className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
            Sample barcode match
          </Badge>
          <p className="mt-3 type-card-title text-ink">{result.food.name}</p>
          <p className="mt-1 text-sm leading-normal text-ink-muted">
            {result.food.categoryLabel} ·{" "}
            {result.food.per100.kcal} kcal /100
            {result.food.servingUnit}
          </p>
          {/* Full macro read, not just kcal — the portion step that follows is
              easier to judge when all four numbers are already on screen. */}
          <dl className="mt-3 grid grid-cols-3 gap-1.5">
            {RESULT_MACROS.map((macro) => (
              <div
                key={macro.key}
                className={cn(
                  "min-w-0 rounded-inner px-2.5 py-2",
                  toneStyles[toneFor(macro.key)].pill
                )}
              >
                <dt className="truncate text-xs font-semibold">
                  {macro.label}
                </dt>
                <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-1">
                  <span className="type-figure text-[19px]">
                    {result.food.per100[macro.key]}g
                  </span>
                  <span className="text-xs text-ink-muted">
                    /100{result.food.servingUnit}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 border-t border-hairline-soft pt-2 text-xs leading-5 text-ink-muted">
            {result.sourceNote}
          </p>
          <Button className="mt-3 w-full sm:w-auto" onClick={() => onSelect(result.food)}>
            Choose portion
          </Button>
        </Card>
      )}
    </section>
  );
}
