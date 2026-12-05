import Link from "next/link";
import { Activity, ArrowLeft, ChevronRight, HeartPulse } from "lucide-react";
import { resolveAppIdentity } from "@/lib/app-identity";
import { ListCard, listRowClassName } from "@/components/ui/list-card";
import { PageHeader } from "@/components/ui/page-header";
import { ScoreLever } from "@/components/daily-detail/score-lever";
import {
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import {
  buildScoreContributors,
  calculateHealthScore,
  nutritionScoreParts,
  type MacroTargets,
  type MacroTotals,
  type MealType,
} from "@/lib/fuelwell-data";
import { getSampleDay } from "@/lib/preview-session";
import { serverCalendarDay } from "@/lib/server-calendar-day";
import { loadDashboardGoalContext, resolveDashboardInputs } from "../dashboard-data";
import { DashboardUnavailable } from "../dashboard-unavailable";

export default async function ScoreDetailPage() {
  const identity = await resolveAppIdentity();
  if (identity.mode === "preview") {
    const sample = getSampleDay();
    const contributors = buildScoreContributors(
      sample.totals,
      sample.targets,
      sample.meals.length
    );
    const healthScore = calculateHealthScore(contributors);

    return (
      <ScoreDetail
        contributors={contributors}
        healthScore={healthScore}
        totals={sample.totals}
        targets={sample.targets}
        mealCount={sample.meals.length}
        loggedTypes={sample.meals.map((meal) => meal.mealType)}
      />
    );
  }

  const { supabase, user } = identity;
  const { date: today } = await serverCalendarDay();

  const [profileResult, logResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("calorie_target, protein_target, carbs_target, fat_target, goal")
      .eq("id", user.id)
      .single(),
    supabase
      .from("daily_logs")
      .select("calories_consumed, protein_consumed, carbs_consumed, fat_consumed")
      .eq("user_id", user.id)
      .eq("log_date", today)
      .maybeSingle(),
  ]);

  const inputs = resolveDashboardInputs(profileResult, logResult);
  if (inputs.unavailable) return <DashboardUnavailable />;
  const totals: MacroTotals = inputs.fallbackTotals;

  const mealCount = totals.calories > 0 ? 1 : 0;
  const goalResult = await loadDashboardGoalContext(supabase, {
    userId: user.id,
    date: today,
    meals: [],
    totals,
    targets: inputs.profileTargets,
    profile: { goal: inputs.profile?.goal },
  });
  if (goalResult.unavailable) return <DashboardUnavailable />;
  const { goalContext } = goalResult;
  const contributors = buildScoreContributors(totals, goalContext.targets, mealCount);
  const healthScore = calculateHealthScore(contributors);

  // The score reads day totals only, so the lever's meal slot follows the clock.
  return (
    <ScoreDetail
      contributors={contributors}
      healthScore={healthScore}
      totals={totals}
      targets={goalContext.targets}
      mealCount={mealCount}
      loggedTypes={[]}
    />
  );
}

const PART_COLORS: Record<string, string> = {
  calories: "var(--color-macro-calories)",
  protein: "var(--color-macro-protein)",
  carbs: "var(--color-macro-carbs)",
  fat: "var(--color-macro-fat)",
};

function ScoreDetail({
  contributors,
  healthScore,
  totals,
  targets,
  mealCount,
  loggedTypes,
}: {
  contributors: ReturnType<typeof buildScoreContributors>;
  healthScore: number | null;
  totals: MacroTotals;
  targets: MacroTargets;
  mealCount: number;
  loggedTypes: MealType[];
}) {
  const parts = (healthScore === null ? null : nutritionScoreParts(totals, targets)) ?? [];
  const widest = Math.max(1, ...parts.map((part) => part.maxPoints));
  const unscored = contributors.filter((contributor) => contributor.score === null && contributor.key !== "nutrition");

  return (
    <div className="min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
      <PageHeader
        title="Health score detail"
        description={
          healthScore === null
            ? "Nothing has inputs today yet, so there is no score to explain."
            : "Only nutrition has inputs today, so it sets the score."
        }
      />

      <div className="flex min-w-0 flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start md:gap-8">
        <section
          aria-label="Health score"
          className="min-w-0 rounded-card border border-hairline bg-surface p-[18px] shadow-e2 md:p-[22px]"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-hairline-soft pb-3.5">
            <p className="type-hero-figure text-[40px] leading-none text-ink">
              {healthScore ?? "--"}
              <span className="ml-1.5 font-sans text-[15px] font-semibold tracking-normal text-ink-muted">/100</span>
            </p>
            <p className="text-[13px] text-ink-muted">
              {healthScore === null ? "No scored inputs yet" : `Nutrition, from ${mealCount} meal${mealCount === 1 ? "" : "s"}`}
            </p>
          </div>

          {healthScore === null ? (
            <p className="mt-3.5 text-sm leading-normal text-ink-muted">
              FuelWell scores only what it can explain. Log a meal and the score splits into calories, protein, carbs and fat.
            </p>
          ) : (
            <>
              <h2 className="mt-3.5 font-sans text-[15px] font-bold text-ink">What makes the {healthScore}</h2>
              <ul className="mt-3 space-y-3.5">
                {parts.map((part) => (
                  <li key={part.key}>
                    <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-2 text-[14px]">
                      <span className="font-bold text-ink">{part.label}</span>
                      <span className="text-ink-muted">
                        <b className="font-bold text-ink">{part.points}</b> of {part.maxPoints} points
                      </span>
                    </div>
                    <div
                      role="img"
                      aria-label={`${part.label}: ${part.points} of ${part.maxPoints} points`}
                      className="h-[9px] overflow-hidden rounded-full bg-track"
                      style={{ width: `${(part.maxPoints / widest) * 100}%` }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${part.maxPoints > 0 ? (part.points / part.maxPoints) * 100 : 0}%`,
                          backgroundColor: PART_COLORS[part.key],
                        }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3.5 text-xs leading-normal text-ink-muted">Bar length is how much each input can add.</p>
            </>
          )}
        </section>

        <div className="flex min-w-0 flex-col gap-4">
          <ScoreLever
            totals={totals}
            targets={targets}
            mealCount={mealCount}
            score={healthScore}
            loggedTypes={loggedTypes}
          />

          {unscored.length > 0 && (
            <ListCard as="ul">
              {unscored.map((contributor) => (
                <li key={contributor.key}>
                  <Link href={contributor.href} className={cn(listRowClassName(false, true), "py-3.5")}>
                    <span aria-hidden="true" className="shrink-0 text-primary-700">
                      {contributor.key === "activity" ? (
                        <Activity className="size-5" strokeWidth={2} />
                      ) : (
                        <HeartPulse className="size-5" strokeWidth={2} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block type-label text-ink">{contributor.label}</span>
                      <span className="mt-0.5 block text-xs text-ink-muted">
                        Not scored · {contributor.status.toLowerCase()}
                      </span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-[18px] shrink-0 text-primary-700" strokeWidth={2} />
                  </Link>
                </li>
              ))}
            </ListCard>
          )}

          <Link
            href="/app/dashboard"
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "self-start")}
          >
            <ArrowLeft aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
