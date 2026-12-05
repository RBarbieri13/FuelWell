import Link from "next/link";
import { Activity, ArrowLeft, ChevronRight, HeartPulse, Salad } from "lucide-react";
import { resolveAppIdentity } from "@/lib/app-identity";
import { Badge } from "@/components/ui/badge";
import {
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { cn } from "@/lib/utils/cn";
import {
  buildScoreContributors,
  calculateHealthScore,
  type MacroTotals,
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

    return <ScoreDetail contributors={contributors} healthScore={healthScore} />;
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

  return <ScoreDetail contributors={contributors} healthScore={healthScore} />;
}

function ScoreDetail({
  contributors,
  healthScore,
}: {
  contributors: ReturnType<typeof buildScoreContributors>;
  healthScore: number | null;
}) {
  const scoredCount = contributors.filter(
    (contributor) => contributor.score !== null
  ).length;

  return (
    <div className="px-4 pt-2 md:px-9 md:pt-8">
      <header className="min-w-0 max-w-[760px]">
        <p className="type-eyebrow text-primary-700">Health score detail</p>
        <h1 className="type-display mt-2.5 text-ink">FuelWell only scores what it can explain.</h1>
      </header>

      <div className="mt-5 flex flex-col gap-4 md:grid md:grid-cols-[minmax(0,1fr)_352px] md:items-start md:gap-10">
        <section
          aria-label="Health score"
          className="rounded-card border border-hairline bg-surface p-[18px] shadow-e2 md:col-start-2 md:row-start-1 md:p-[22px]"
        >
          <p className="type-hero-figure text-[34px] text-ink">
            {healthScore ?? "--"}
            {healthScore !== null && (
              <span className="ml-1 font-sans text-[15px] font-semibold tracking-normal text-ink-muted">/100</span>
            )}
          </p>

          {/* The headline number is meaningless without its scale, so the
              bar carries the 0-100 axis it is measured against. */}
          <div
            className="mt-3"
            role="img"
            aria-label={
              healthScore === null
                ? "No health score yet. Zero of three contributors scored."
                : `Health score ${healthScore} out of 100, from ${scoredCount} of ${contributors.length} contributors.`
            }
          >
            <div className="relative h-[9px] overflow-hidden rounded-full bg-track">
              {healthScore !== null && (
                <div
                  className="h-full rounded-full bg-primary-500"
                  style={{ width: `${Math.min(Math.max(healthScore, 0), 100)}%` }}
                />
              )}
              {/* Quartile gridlines — a bar without them has no reference. */}
              {[25, 50, 75].map((mark) => (
                <span
                  key={mark}
                  aria-hidden="true"
                  className="absolute inset-y-0 w-0.5 bg-surface"
                  style={{ left: `${mark}%` }}
                />
              ))}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-xs text-ink-muted">
              <span>0</span>
              <span>50</span>
              <span>100</span>
            </div>
          </div>

          <p className="mt-3 text-sm leading-normal text-ink-muted">
            {healthScore === null
              ? "No score yet because no scored inputs exist."
              : "Average of the scored contributors below."}
          </p>
          <p className="mt-4 border-t border-hairline-soft pt-4 text-[15px] leading-normal text-ink">
            Nutrition, activity, and recovery each need real inputs. Missing inputs are shown as missing instead of being filled with fake green progress.
          </p>
          <Badge variant="neutral" className="mt-3">
            {scoredCount} of {contributors.length} contributors scored
          </Badge>
        </section>

        <ul className="min-w-0 overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 divide-y divide-hairline-soft md:col-start-1 md:row-start-1">
          {contributors.map((contributor) => (
            <li key={contributor.key}>
              <Link
                href={contributor.href}
                className="flex items-start gap-3 px-4 py-4 transition-colors hover:bg-page md:px-5"
              >
                <span aria-hidden="true" className="mt-0.5 shrink-0 text-primary-700">
                  {contributor.key === "nutrition" && <Salad className="size-5" strokeWidth={2} />}
                  {contributor.key === "activity" && <Activity className="size-5" strokeWidth={2} />}
                  {contributor.key === "recovery" && <HeartPulse className="size-5" strokeWidth={2} />}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-6">
                  <div className="min-w-0">
                    <h2 className="type-card-title text-ink">{contributor.label}</h2>
                    <p className="mt-0.5 text-sm font-semibold text-ink-muted">
                      {contributor.status}
                    </p>
                    <p className="mt-2 max-w-2xl text-sm leading-normal text-ink-muted">
                      {contributor.detail}
                    </p>
                    <p className="mt-2 text-sm font-semibold text-primary-700">
                      Next: {contributor.nextAction}
                    </p>
                  </div>
                  <div className="min-w-0 md:w-32 md:shrink-0 md:text-right">
                    {contributor.score !== null ? (
                      <p className="type-figure text-ink">
                        {contributor.score}
                        <span className="ml-0.5 font-sans text-[13px] font-semibold text-ink-muted">
                          /100
                        </span>
                      </p>
                    ) : (
                      <Badge variant="neutral" dot>
                        No inputs yet
                      </Badge>
                    )}
                    <p className="mt-1 text-xs text-ink-muted">contributor score</p>
                    {contributor.score !== null && (
                      <div className="mt-2 w-32 max-w-full md:ml-auto">
                        <ProgressMeter
                          value={contributor.score}
                          target={100}
                          size="sm"
                          color="var(--color-primary-500)"
                          label={`${contributor.label} contributor score: ${contributor.score} out of 100`}
                        />
                        <div className="mt-1 flex items-center justify-between text-xs text-ink-muted">
                          <span>0</span>
                          <span>100</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
                <ChevronRight
                  aria-hidden="true"
                  className="mt-1 size-5 shrink-0 text-primary-700"
                  strokeWidth={2}
                />
              </Link>
            </li>
          ))}
        </ul>
      </div>

      <Link
        href="/app/dashboard"
        className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "mt-5")}
      >
        <ArrowLeft aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
        Back to dashboard
      </Link>
    </div>
  );
}
