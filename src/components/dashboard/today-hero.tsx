import { ChevronRight } from "lucide-react";
import { CalorieRing } from "@/components/dashboard/calorie-ring";
import { Tag } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import type { MacroTargets, MacroTotals } from "@/lib/fuelwell-data";

const CARD = "rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5";

/**
 * TDY-01: one card answers "what is left today". The ring is calories, the
 * serif figure is protein, the two tags are carbs and fat, and the footer
 * opens the meal makeup.
 */
export function TodayHeroCard({
  totals,
  targets,
  left,
  mealCount,
  onBreakdown,
  className,
}: {
  totals: MacroTotals;
  targets: MacroTargets;
  left: MacroTotals;
  mealCount: number;
  onBreakdown: () => void;
  className?: string;
}) {
  const proteinShare = targets.protein > 0 ? Math.min(totals.protein / targets.protein, 1) : 0;
  return (
    <section aria-labelledby="dashboard-plate-heading" data-testid="dashboard-fuel-card" className={cn(CARD, className)}>
      <h2 id="dashboard-plate-heading" className="sr-only">
        {"Today's plate"}
      </h2>
      <div className="flex items-center gap-4 md:gap-5">
        <CalorieRing consumed={totals.calories} target={targets.calories} emphasis="card" />
        <div className="min-w-0 flex-1">
          <p className="type-hero-figure text-[32px] text-sky-700">{left.protein}g</p>
          <p className="mt-1 text-[13px] text-ink-muted">protein left of {targets.protein}g</p>
          <div
            role="meter"
            aria-label="Protein eaten"
            aria-valuemin={0}
            aria-valuemax={targets.protein}
            aria-valuenow={Math.min(totals.protein, targets.protein)}
            aria-valuetext={`${totals.protein} of ${targets.protein} grams`}
            className="mt-2.5 h-2 overflow-hidden rounded-full bg-track"
          >
            <div className="h-full rounded-full bg-sky-500" style={{ width: `${proteinShare * 100}%` }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-1">
            <Tag variant="warning" className="whitespace-nowrap px-2">{left.carbs}g carbs left</Tag>
            <Tag variant="error" className="whitespace-nowrap px-2">{left.fat}g fat left</Tag>
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-hairline pt-1">
        <p className="min-w-0 text-[13px] text-ink-muted">
          <span className="font-bold text-ink">{totals.calories.toLocaleString("en-US")}</span> of{" "}
          {targets.calories.toLocaleString("en-US")} kcal · {mealCount} {mealCount === 1 ? "meal" : "meals"}
        </p>
        <button
          type="button"
          onClick={onBreakdown}
          aria-haspopup="dialog"
          className="fw-press -mr-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
        >
          Breakdown
          <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
        </button>
      </div>
    </section>
  );
}

/** TDY-04: the first day shows the plan, not an empty ring. */
export function FirstDayPlanCard({ targets, className }: { targets: MacroTargets; className?: string }) {
  return (
    <section aria-labelledby="dashboard-plan-heading" data-testid="dashboard-fuel-card" className={cn(CARD, className)}>
      <div className="flex items-center gap-4 md:gap-5">
        <CalorieRing consumed={0} target={targets.calories} emphasis="card" planned />
        <div className="min-w-0 flex-1">
          <h2 id="dashboard-plan-heading" className="type-eyebrow text-primary-700">
            Your plan is ready
          </h2>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <Tag variant="info" size="lg">{targets.protein}g protein</Tag>
            <Tag variant="warning" size="lg">{targets.carbs}g carbs</Tag>
            <Tag variant="error" size="lg">{targets.fat}g fat</Tag>
          </div>
          <p className="mt-3 text-[13px] leading-normal text-ink-muted">
            From your setup answers. Change it in Settings.
          </p>
        </div>
      </div>
    </section>
  );
}
