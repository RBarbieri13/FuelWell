import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListCard } from "@/components/ui/list-card";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { SectionHeader } from "@/components/ui/section-header";
import { MenuSaveAction } from "@/components/coach/menu-save-action";
import { cn } from "@/lib/utils/cn";

// Illustrative figures for the decision shape on this page — this route is a
// static explainer and is not wired to the signed-in user's day log. Every
// surface that renders them says "example" so they are never mistaken for a
// live remaining allowance.
const EXAMPLE_CALORIE_BUDGET = 1400;
const EXAMPLE_PROTEIN_BUDGET = 102;

const menuOptions = [
  {
    rank: "Best fit",
    confidenceDotClass: "bg-primary-600",
    badgeVariant: "success" as const,
    name: "Grilled chicken bowl",
    detail: "High protein, steady carbs, easy to customize.",
    calories: 610,
    protein: 48,
    carbs: 58,
    fat: 18,
    confidence: "High confidence estimate",
    sourceNote: "Menu-style estimate; confirm sauces and portion size.",
    reason: "Fits the 700 kcal dinner room and closes the protein gap fastest.",
  },
  {
    rank: "Good backup",
    confidenceDotClass: "bg-sky-600",
    badgeVariant: "info" as const,
    name: "Salmon salad with rice",
    detail: "Better fats, moderate carbs, lighter finish.",
    calories: 540,
    protein: 39,
    carbs: 42,
    fat: 22,
    confidence: "Medium confidence estimate",
    sourceNote: "Rice amount and dressing can move calories quickly.",
    reason: "Useful when appetite is lower but protein still matters.",
  },
  {
    rank: "Ask first",
    confidenceDotClass: "bg-lemon-600",
    badgeVariant: "warning" as const,
    name: "Burger with fries",
    detail: "Likely higher fat and sodium; portion details matter.",
    calories: 920,
    protein: 36,
    carbs: 82,
    fat: 46,
    confidence: "Low confidence estimate",
    sourceNote: "Toppings, fries size, and sauce need confirmation before saving.",
    reason: "Could fit if lunch was light, but the coach should confirm toppings and sides.",
  },
];

export default function MenuChoiceReviewPage() {
  return (
    <div className="px-4 pt-2 md:px-9 md:py-8">
      <header>
        <p className="type-eyebrow text-primary-700">Menu choice review</p>
        <h1 className="mt-2 type-display text-ink">Pick the meal that fits today</h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-normal text-ink-muted">
          Upload a menu or screenshot in Coach, then use this decision shape to rank choices before logging.
        </p>
      </header>

      <div className="mt-5 grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_352px] md:grid-rows-[auto_1fr] md:gap-x-10">
        <section className="min-w-0 rounded-card border border-mint-line bg-mint-block p-4 md:col-start-2 md:row-start-1 md:self-start md:p-[18px]">
          <p className="type-eyebrow text-primary-700">Decision rules</p>
          <h2 className="mt-2 type-statement text-ink">
            The coach should rank options, not just identify food.
          </h2>
          <p className="mt-1.5 text-sm leading-normal text-neutral-600">
            Menu support works best when the answer explains how each option fits the user&apos;s calories, protein, preferences, restrictions, and the next few hours of the day.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="text-[13px] font-bold text-ink">Sample day used below</p>
            <Badge variant="warning" size="sm">
              Example
            </Badge>
          </div>
          <dl className="mt-2 divide-y divide-hairline-soft overflow-hidden rounded-inner bg-surface">
            {[
              { label: "Calories left", value: "1,400 kcal" },
              { label: "Protein left", value: "102g" },
              { label: "Before saving", value: "Confirm sides" },
            ].map(({ label, value }) => (
              <div key={label} className="flex min-h-11 items-center justify-between gap-3 px-3.5 py-2.5">
                <dt className="min-w-0 truncate text-sm text-ink-muted">{label}</dt>
                <dd className="shrink-0 text-sm font-bold text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <Link
            href="/app/coach"
            className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md, "mt-4")}
          >
            Analyze a menu
            <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
          </Link>
        </section>

        <ListCard as="ol" className="min-w-0 md:col-start-1 md:row-span-2 md:row-start-1 md:self-start">
          {menuOptions.map((option) => {
            // Fit is read against the same example budget the meters use.
            const fits = option.calories <= EXAMPLE_CALORIE_BUDGET;
            return (
              <li key={option.name} className="px-4 py-4 md:px-[18px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge dot variant={option.badgeVariant}>
                    {option.rank}
                  </Badge>
                  <Badge variant={fits ? "success" : "warning"}>{fits ? "Fits" : "Over"}</Badge>
                </div>
                <h2 className="mt-3 type-card-title text-[21px] text-ink">{option.name}</h2>
                <p className="mt-1 text-sm leading-normal text-ink-muted">{option.detail}</p>
                <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:gap-4">
                  <Metric
                    label="Calories"
                    unit="kcal"
                    amount={option.calories}
                    max={EXAMPLE_CALORIE_BUDGET}
                    color="var(--color-macro-calories)"
                  />
                  <Metric
                    label="Protein"
                    unit="g"
                    amount={option.protein}
                    max={EXAMPLE_PROTEIN_BUDGET}
                    color="var(--color-macro-protein)"
                  />
                </div>
                {/* Carbs and fat have no budget on this screen to measure
                    against, so they are stated as figures rather than faked
                    into bars, swatched with the same macro roles used in every
                    other FuelWell chart. */}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <MacroFact label="Carbs" amount={option.carbs} swatch="var(--color-macro-carbs)" />
                  <MacroFact label="Fat" amount={option.fat} swatch="var(--color-macro-fat)" />
                </div>
                <p className="mt-2.5 flex items-center gap-2 text-xs font-semibold text-ink-muted">
                  <span
                    aria-hidden="true"
                    className={`size-1.5 shrink-0 rounded-full ${option.confidenceDotClass}`}
                  />
                  <span className="min-w-0">{option.confidence}</span>
                </p>
                <p className="mt-3 rounded-inner bg-page px-3.5 py-3 text-sm leading-normal text-ink">
                  {option.reason}
                </p>
                <MenuSaveAction
                  option={{
                    name: option.name,
                    calories: option.calories,
                    protein: option.protein,
                    carbs: option.carbs,
                    fat: option.fat,
                    confidence: option.confidence,
                    sourceNote: option.sourceNote,
                  }}
                />
              </li>
            );
          })}
        </ListCard>

        <Card className="min-w-0 md:col-start-2 md:self-start">
          <SectionHeader
            as="h2"
            title="What the coach should return"
            description="Ranked choices, nutrition estimates, uncertainty, swaps, and a one-tap logging recommendation."
          />
          <Link
            href="/app/coach?prompt=Rank%20this%20menu%20for%20my%20remaining%20calories%20and%20protein."
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "mt-4")}
          >
            Start menu chat
            <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
          </Link>
        </Card>
      </div>
    </div>
  );
}

/**
 * One labelled meter per macro. The bar carries a scale — the value on the left,
 * the budget it is measured against on the right — so it reads as a measurement
 * rather than as decoration, and an option that exceeds the example room shows
 * as over (coral + hatched) instead of silently pinning at full width.
 *
 * `max` is the page's illustrative budget, not the signed-in user's remaining
 * allowance, so every label — visible and accessible — says "example budget".
 */
function Metric({
  label,
  unit,
  amount,
  max,
  color,
}: {
  label: string;
  unit: string;
  amount: number;
  max: number;
  color: string;
}) {
  const share = Math.round((amount / max) * 100);
  const isOver = amount > max;

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-bold text-ink">
          {/* The swatch ties the label to the fill colour of its own bar, so
              two stacked meters are never read against the wrong scale. */}
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: color }}
          />
          <span className="truncate">{label}</span>
        </span>
        <span className="shrink-0 text-[13px] font-bold text-ink">
          {amount.toLocaleString()}
          <span className="ml-0.5 font-normal text-ink-muted">{unit}</span>
        </span>
      </div>
      <ProgressMeter
        className="mt-1.5"
        size="sm"
        value={amount}
        target={max}
        color={color}
        label={`${label}: ${amount.toLocaleString()}${unit} against a ${max.toLocaleString()}${unit} example budget (${share}%)`}
      />
      <p
        className={cn(
          "mt-1 text-xs",
          // Over-budget is a different reading, not a bigger one — it gets the
          // coral role the meter itself switches to.
          isOver ? "text-accent-700" : "text-ink-muted"
        )}
      >
        {isOver ? "over" : `${share}%`} of a {max.toLocaleString()}
        {unit} example budget
      </p>
    </div>
  );
}

/**
 * A macro with no budget on this screen. Stated as a plain figure with its
 * chart swatch — inventing a target just to draw a bar would be a lie.
 */
function MacroFact({
  label,
  amount,
  swatch,
}: {
  label: string;
  amount: number;
  swatch: string;
}) {
  return (
    <span className="flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: swatch }}
      />
      <span className="text-[13px] text-ink-muted">{label}</span>
      <span className="text-[13px] font-bold text-ink">{amount}g</span>
    </span>
  );
}
