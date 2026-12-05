import Link from "next/link";
import { CircleCheck, Clock } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { recipeFit, type MacrosLeft } from "@/lib/recipe-browse";
import type { Recipe } from "@/lib/recipes-data";

export type MacroKey = "calories" | "protein" | "carbs" | "fat";

const FILL: Record<MacroKey, string> = {
  calories: "bg-macro-calories",
  protein: "bg-macro-protein",
  carbs: "bg-macro-carbs",
  fat: "bg-macro-fat",
};

/** Flat meter (kit `.meter`). Past 100% it fills coral, the over role. */
export function MacroMeter({
  macro,
  ratio,
  className,
  size = "sm",
}: {
  macro: MacroKey;
  ratio: number;
  className?: string;
  size?: "sm" | "md";
}) {
  const over = ratio > 1;
  return (
    <span
      aria-hidden="true"
      className={cn("relative block overflow-hidden rounded-full bg-track", size === "sm" ? "h-1.5" : "h-[9px]", className)}
    >
      <span
        className={cn("block h-full rounded-full", over ? "bg-macro-fat" : FILL[macro])}
        style={{ width: `${Math.max(0, Math.min(ratio, 1)) * 100}%` }}
      />
    </span>
  );
}

export const pct = (ratio: number) => (Number.isFinite(ratio) ? Math.round(ratio * 100) : 999);

/**
 * RCP-06: the share of today's remaining kcal and protein one serving uses.
 * When the kcal go over, one coral line says by how much.
 */
export function FitBars({ recipe, left, className }: { recipe: Recipe; left: MacrosLeft; className?: string }) {
  const fit = recipeFit(recipe, left);
  if (fit.kcalOver > 0) {
    return (
      <div className={cn("flex w-full min-w-0 flex-col gap-1.5", className)}>
        <p className="text-xs text-ink-muted">
          <b className="font-bold text-ink">{recipe.perServing.calories} kcal</b> is{" "}
          <b className="font-bold text-accent-700">{fit.kcalOver.toLocaleString()} over</b> what&apos;s left today
        </p>
        <span className="flex min-w-0 items-center gap-2 text-xs text-ink-muted">
          <MacroMeter macro="calories" ratio={fit.kcalShare} className="flex-1" />
          <span className="whitespace-nowrap">
            <b className="font-bold text-ink">{pct(fit.kcalShare)}%</b> kcal
          </span>
        </span>
      </div>
    );
  }
  const otherOver = fit.over.filter((macro) => macro !== "calories");
  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-1", className)}>
      <div
        className="grid w-full min-w-0 grid-cols-2 gap-3 text-xs text-ink-muted"
        aria-label={`One serving uses ${pct(fit.kcalShare)}% of the kcal and ${pct(fit.proteinShare)}% of the protein left today`}
        role="img"
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <MacroMeter macro="calories" ratio={fit.kcalShare} className="min-w-6 flex-1" />
          <span className="whitespace-nowrap">
            <b className="font-bold text-ink">{pct(fit.kcalShare)}%</b> kcal
          </span>
        </span>
        <span className="flex min-w-0 items-center gap-1.5">
          <MacroMeter macro="protein" ratio={Math.min(fit.proteinShare, 1)} className="min-w-6 flex-1" />
          <span className="whitespace-nowrap">
            <b className="font-bold text-ink">{pct(fit.proteinShare)}%</b> protein
          </span>
        </span>
      </div>
      {otherOver.length > 0 && (
        <p className="text-xs font-semibold text-accent-700">Over on {otherOver.join(" and ")} left today</p>
      )}
    </div>
  );
}

export type RecipePlanStatus = { label: string; href: string };

/** "In plan · Mon" / "Logged today", a sky status tag that links to its surface. */
export function PlanStatusTag({ status, link = true }: { status: RecipePlanStatus; link?: boolean }) {
  const className =
    "relative inline-flex h-[22px] max-w-full items-center gap-1 self-start rounded-full bg-sky-50 px-2 text-[11px] font-bold whitespace-nowrap text-sky-700";
  const body = (
    <>
      <CircleCheck aria-hidden="true" className="size-3 shrink-0" strokeWidth={2.4} />
      <span className="truncate">{status.label}</span>
    </>
  );
  if (!link) return <span className={className}>{body}</span>;
  return (
    <Link
      href={status.href}
      className={cn(className, "transition-colors before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] hover:bg-sky-100")}
    >
      {body}
    </Link>
  );
}

/** White "30 min" tag laid over a plate. */
export function TimeTag({ minutes }: { minutes: number }) {
  return (
    <span className="inline-flex h-7 items-center gap-1 rounded-full bg-surface px-2.5 text-xs font-bold text-ink">
      <Clock aria-hidden="true" className="size-3" strokeWidth={2.4} />
      {minutes} min
    </span>
  );
}
