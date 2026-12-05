"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, MessageSquare } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FirstDayPlanCard, TodayHeroCard } from "@/components/dashboard/today-hero";
import { NextStepMint, SMALL_LINK } from "@/components/dashboard/next-step-mint";
import { MealMakeupSheet } from "@/components/dashboard/meal-makeup-sheet";
import { DayTimeline } from "@/components/dashboard/day-timeline";
import { WeekRings } from "@/components/dashboard/week-rings";
import { PlanTiles, ScoreCard } from "@/components/dashboard/plan-tiles";
import { FirstDayGuide } from "@/components/dashboard/first-day-guide";
import { LogWeightSheet } from "@/components/progress/log-weight-sheet";
import { cn } from "@/lib/utils/cn";
import type { MacroTargets, MacroTotals, MealRecord } from "@/lib/fuelwell-data";
import { buildCoachVerdict, formatMealType, remaining } from "@/lib/fuelwell-data";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";
import { useTodayScore } from "@/lib/today-score";
import { startEmptyPreviewDay, useDayBudget } from "@/lib/use-day-log";
import { useDeviceClock } from "@/lib/use-device-clock";
import { useDeviceDays } from "@/lib/use-device-days";
import { useIsNewPreviewUser } from "@/lib/preview-user-kind";
import { useCoachSentDay } from "@/lib/coach-activity";
import { useUnits } from "@/components/settings/use-units";
import { useBodyLog } from "@/lib/use-body-log";
import { useWorkoutLog } from "@/lib/use-workout-log";
import { nextOpenMeal } from "@/lib/next-open-meal";
import { firstDayActive, firstDaySteps, needsFirstDayStart, nextFirstDayStep, useFirstDayRecord, writeFirstDay } from "@/lib/first-day";
import { buildWeekRings, firstName, greetingFor, longDateLabel, monthDayLabel, nextStep } from "@/lib/today-view";
import {
  LB_PER_KG,
  formatWeight,
  previewHistorySource,
  sampleMealCount,
  sampleWeights,
  weightUnitFor,
  withSampleWeights,
  type HistorySource,
  type WeightPoint,
} from "@/lib/progress-view";
import { localIsoDate, sampleDayTotals } from "@/components/progress/sample-history";
import { daysBetween, weekdayShort } from "@/lib/nutrition-week";

const NO_MEALS: MealRecord[] = [];

function remainingOf(totals: MacroTotals, targets: MacroTargets): MacroTotals {
  return {
    calories: remaining(totals.calories, targets.calories),
    protein: remaining(totals.protein, targets.protein),
    carbs: remaining(totals.carbs, targets.carbs),
    fat: remaining(totals.fat, targets.fat),
  };
}

// router.refresh re-runs the dashboard's server reads; a link to the URL the
// user is already on is not guaranteed to.
// An error boundary only clears through its own retry; router.refresh alone
// re-fetches the page but leaves the boundary showing this card.
export function DashboardRetryButton({ retry }: { retry?: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button type="button" size="lg" className="w-full md:w-auto md:px-8" disabled={pending} onClick={() => startTransition(() => (retry ? retry() : router.refresh()))}>
      {pending ? "Trying again…" : "Try again"}
    </Button>
  );
}

interface DashboardClientProps {
  /** Who device-only records belong to: the user id, or "preview" for the sample user. */
  scope: string;
  serverToday: string;
  history: HistorySource;
  /** Weight from the setup answers, for the first day before any weigh-in. */
  setupWeightLb?: number | null;
  displayName: string;
  targets: MacroTargets;
  fallbackTotals: MacroTotals;
  meals: MealRecord[];
  onboardingComplete: boolean;
  goal: string;
  dietaryPreference: string;
  allergies: string[];
  activityUnavailable?: boolean;
}

export function ActivityUnavailableNotice() {
  return (
    <Card padding="sm" role="status">
      <p className="text-sm leading-normal text-ink-muted">
        Activity from your connected device is unavailable, so today&apos;s targets do not include it.
      </p>
    </Card>
  );
}

export function DashboardClient({
  scope,
  serverToday,
  history,
  setupWeightLb = null,
  displayName,
  targets,
  fallbackTotals,
  meals,
  onboardingComplete,
  activityUnavailable = false,
}: DashboardClientProps) {
  const previewOverride = usePreviewOnboardingOverride();
  const { today, hour } = useDeviceClock(serverToday);
  const isPreview = scope === "preview";
  // Lead decision A: a new preview user never sees sample data, and keeps
  // device records apart from the default sample user's.
  const newUser = useIsNewPreviewUser() && isPreview;
  const recordScope = newUser ? "preview-new" : scope;
  const [setupCompleteBanner, setSetupCompleteBanner] = useState(false);
  const [makeupOpen, setMakeupOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);
  const { record: firstDay } = useFirstDayRecord(recordScope);
  const coachSentDay = useCoachSentDay(scope);
  const { units } = useUnits();
  const unit = weightUnitFor(units);

  useEffect(() => {
    // Both the URL check and the cleanup live inside the frame callback so a
    // StrictMode double-invoke (which cancels the first frame) still sees the
    // completion param on the second run.
    const frame = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      const completedNow = params.get("setup") === "complete" || params.get("preview") === "new-user-complete";
      const day = localIsoDate();
      // DECISIONS call 9: a new preview user starts on an empty first day, once per setup run.
      const completion = isPreview
        ? newUser ? previewOverride?.completedAt ?? null : null
        : completedNow ? `setup:${day}` : null;
      if (completion && needsFirstDayStart(firstDay, completion)) {
        writeFirstDay(recordScope, { date: day, startedBy: completion, coachAsked: false });
        if (isPreview) startEmptyPreviewDay();
      }
      if (!completedNow) return;
      setSetupCompleteBanner(true);
      params.delete("setup");
      params.delete("preview");
      const query = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (query ? `?${query}` : ""));
    });
    return () => cancelAnimationFrame(frame);
  }, [firstDay, isPreview, newUser, previewOverride?.completedAt, recordScope]);

  const effectiveDisplayName = previewOverride?.data?.displayName?.trim() || displayName;
  const effectiveOnboardingComplete = onboardingComplete || Boolean(previewOverride);
  const firstDayToday = firstDay?.date === today;

  // Live client store wins for today's view: meals logged from Log or Coach
  // chat update these totals immediately (D-gate). Server meals are the
  // fallback for first paint / signed-in history. On a preview first day the
  // sample meals are not offered as the seed.
  const { meals: todaysMeals, totals, contributors, healthScore } = useTodayScore({
    serverMeals: isPreview && (firstDayToday || newUser) ? NO_MEALS : meals,
    fallbackTotals,
    targets,
  });

  // Lead decision B: the one kcal-left source. The server's targets stand in
  // only until the plan has loaded, so a signed-in day never shows the sample targets.
  const budget = useDayBudget();
  const dayTargets = budget.loaded ? budget.context.targets : targets;
  const left = budget.loaded ? budget.context.remaining : remainingOf(totals, targets);

  const { entries: bodyEntries } = useBodyLog();
  const realWeights: WeightPoint[] = bodyEntries
    .filter((entry) => typeof entry.weightKg === "number" && Number.isFinite(entry.weightKg))
    .map((entry) => ({ date: entry.date, lb: (entry.weightKg as number) * LB_PER_KG }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const loggedWeight = realWeights.at(-1) ?? null;
  const weighedToday = loggedWeight?.date === today;
  // The default sample user's own weigh-ins join the labelled sample series
  // (lead decision G); a new preview user has only their own.
  const sampleUser = isPreview && !newUser;
  const weights = sampleUser ? withSampleWeights(sampleWeights(today, 30), realWeights) : realWeights;
  const latest = weights.at(-1) ?? null;
  const sampleWeight = latest && sampleUser && !realWeights.some((point) => point.date === latest.date) ? latest : null;
  const lastWeight = latest;
  const setupLb = isPreview ? Number(previewOverride?.data?.weightLb) || null : setupWeightLb;

  const { workouts } = useWorkoutLog();
  const todaysWorkouts = workouts.filter((workout) => localIsoDate(new Date(workout.loggedAt)) === today);
  const workoutSummary = todaysWorkouts.length
    ? `${todaysWorkouts[0].name} · ${todaysWorkouts[0].durationMin} min${
        todaysWorkouts.length > 1 ? ` · ${todaysWorkouts.length - 1} more` : ""
      }`
    : null;

  const steps = firstDaySteps({ mealCount: todaysMeals.length, weighedToday, coachAsked: coachSentDay === today });
  const showFirstDay = firstDayActive(firstDay, today, steps);
  const nextFirst = nextFirstDayStep(steps);
  const sampleMeals = sampleUser && !firstDayToday;
  const deviceDays = useDeviceDays(newUser, 7, today);
  const weekHistory: HistorySource = isPreview ? previewHistorySource(newUser, deviceDays) : history;

  const slot = nextOpenMeal(todaysMeals.map((meal) => meal.mealType), new Date(`${today}T${String(hour).padStart(2, "0")}:00:00`));
  const step = nextStep({
    slot,
    totals,
    targets: dayTargets,
    caloriesLeft: left.calories,
    proteinLeft: left.protein,
    mealCount: todaysMeals.length,
  });
  const coachVerdict = buildCoachVerdict(totals, dayTargets, todaysMeals.length);
  const slotHref = `/app/log?meal=${slot}`;
  const nowStatus = `${left.calories.toLocaleString("en-US")} kcal · ${left.protein}g protein left`;

  const weekDays = buildWeekRings({
    today,
    todayCalories: totals.calories,
    todayMealCount: todaysMeals.length,
    targetCalories: dayTargets.calories,
    pastDay: (date, back) => {
      if (weekHistory.kind === "sample") {
        return { calories: sampleDayTotals(back).calories, mealCount: sampleMealCount(back), sample: true };
      }
      const day = weekHistory.kind === "account" ? weekHistory.days.find((candidate) => candidate.date === date) : undefined;
      return { calories: day?.calories ?? 0, mealCount: day?.mealCount ?? (weekHistory.kind === "account" ? 0 : null), sample: false };
    },
  });

  const weighInText = sampleWeight
    ? `Sample ${formatWeight(sampleWeight.lb, unit)} · log yours`
    : lastWeight
    ? weighedToday
      ? `${formatWeight(lastWeight.lb, unit)} today`
      : `Last ${formatWeight(lastWeight.lb, unit)} on ${
          daysBetween(lastWeight.date, today) < 7 ? weekdayShort(lastWeight.date) : monthDayLabel(lastWeight.date)
        }`
    : "No weigh-ins yet";

  const greeting = `${greetingFor(hour)}, ${firstName(effectiveDisplayName)}`;

  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-2 pb-6 md:px-8 md:pt-6",
        "lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-[18px] lg:px-9 lg:pt-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_340px]",
        showFirstDay
          ? "lg:[grid-template-areas:'head_side'_'hero_side'_'mint_side'_'day_side'] xl:[grid-template-areas:'head_head_side'_'hero_mint_side'_'day_day_side']"
          : "lg:[grid-template-areas:'head_week'_'hero_note'_'mint_note'_'day_side'] xl:[grid-template-areas:'head_head_week'_'hero_mint_note'_'day_day_side']"
      )}
    >
      {!showFirstDay && (
        <WeekRings days={weekDays} today={today} unavailable={weekHistory.kind === "unavailable"} className="lg:self-start lg:[grid-area:week]" />
      )}

      <div className="flex min-w-0 flex-col gap-3 lg:[grid-area:head]">
        <header className="min-w-0">
          {/* "Today" is its own element: the iOS UI tests wait for a label that is exactly "Today". Not uppercased, so the accessible text matches. */}
          <p className="flex flex-wrap items-baseline gap-x-2 text-[13px] text-ink-muted">
            <span className="font-bold text-primary-700">Today</span>
            <span className="max-[359px]:hidden">{longDateLabel(today)}</span>
            <span className="min-[360px]:hidden">{longDateLabel(today, true)}</span>
          </p>
          <h1 className="type-display mt-1 text-ink">{greeting}</h1>
        </header>

        {(setupCompleteBanner || activityUnavailable || !effectiveOnboardingComplete) && (
          <div className="flex flex-col gap-3">
            {setupCompleteBanner && (
              <Card padding="sm" role="status">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 flex-1 text-sm font-semibold text-ink">
                    Setup complete — your plan and targets are live.
                  </p>
                  <Button variant="ghost" size="sm" onClick={() => setSetupCompleteBanner(false)} className="-mr-2 shrink-0">
                    Done
                  </Button>
                </div>
              </Card>
            )}
            {activityUnavailable && <ActivityUnavailableNotice />}
            {!effectiveOnboardingComplete && (
              <Link
                href="/app/onboarding"
                className="fw-press group flex items-center justify-between gap-4 rounded-card border border-hairline bg-surface p-4 shadow-e2 transition-colors hover:border-primary-200"
              >
                <div className="min-w-0">
                  <p className="text-[15px] font-bold leading-snug text-ink">Take the 3-minute setup quiz</p>
                  <p className="mt-0.5 text-sm leading-normal text-ink-muted">
                    Targets, coach context, and meal suggestions all start here.
                  </p>
                </div>
                <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
              </Link>
            )}
          </div>
        )}
      </div>

      {showFirstDay ? (
        <>
          <FirstDayPlanCard targets={dayTargets} totals={totals} left={left} className="lg:[grid-area:hero]" />
          <NextStepMint
            className="xl:self-stretch lg:[grid-area:mint]"
            eyebrow={`First day · step ${nextFirst?.number ?? 3} of 3`}
            statement={
              nextFirst?.step.id === "meal"
                ? "Log your first meal and today starts to fill in."
                : nextFirst?.step.id === "weight"
                  ? todaysMeals.length > 0
                    ? "One meal in. A weigh-in gives your trend its starting point."
                    : "A weigh-in gives your trend its starting point."
                  : "Ask Coach one question. It already knows your plan."
            }
            primary={
              nextFirst?.step.id === "coach"
                ? { href: "/app/coach", label: "Ask coach" }
                : { href: todaysMeals.length === 0 ? "/app/log" : slotHref, label: todaysMeals.length === 0 ? "Log first meal" : `Log ${formatMealType(slot).toLowerCase()}` }
            }
            secondary={{ href: `${slotHref}&mode=photo`, label: "Snap photo", photo: true }}
          />
          <FirstDayGuide
            className="lg:[grid-area:day]"
            steps={steps}
            weightDetail={setupLb ? `${formatWeight(setupLb, unit)} from setup` : "Any scale works"}
            onLogWeight={() => setWeightOpen(true)}
          />
        </>
      ) : (
        <>
          <TodayHeroCard
            className="lg:[grid-area:hero]"
            totals={totals}
            targets={dayTargets}
            left={left}
            mealCount={todaysMeals.length}
            onBreakdown={() => setMakeupOpen(true)}
          />
          <NextStepMint
            className="xl:self-stretch lg:[grid-area:mint]"
            eyebrow={step.eyebrow}
            statement={step.statement}
            primary={{ href: slotHref, label: `Log ${step.slotLabel.toLowerCase()}` }}
            secondary={
              todaysMeals.length === 0
                ? { href: `${slotHref}&mode=photo`, label: "Snap photo", photo: true }
                : { href: coachVerdict.href, label: coachVerdict.action }
            }
          />
          <DayTimeline
            className="lg:[grid-area:day]"
            meals={todaysMeals}
            nowStatus={nowStatus}
            openSlot={slot}
            workoutSummary={workoutSummary}
            weighIn={{ today: weighedToday, text: weighInText }}
            onLogWeight={() => setWeightOpen(true)}
            sampleMeals={sampleMeals}
          />
          <section
            aria-labelledby="dashboard-note-heading"
            className="rounded-card border border-hairline bg-surface p-4 shadow-e2 xl:self-stretch lg:[grid-area:note] md:p-5"
          >
            <h2 id="dashboard-note-heading" className="type-eyebrow text-primary-700">
              Coach note
            </h2>
            <p className="mt-2.5 text-[15px] leading-normal text-ink">
              {todaysMeals.length > 0 || totals.calories > 0
                ? coachVerdict.body
                : "No meals, workouts, or recovery inputs are logged yet. FuelWell will show the missing pieces instead of inventing green progress."}
            </p>
            <Link href="/app/coach" className={cn(SMALL_LINK, "mt-3")}>
              <MessageSquare aria-hidden="true" className="size-4" strokeWidth={2.2} />
              Ask coach
            </Link>
          </section>
        </>
      )}

      <div className="flex min-w-0 flex-col gap-4 lg:[grid-area:side]">
        <PlanTiles />
        <ScoreCard healthScore={healthScore} contributors={contributors} />
      </div>

      <MealMakeupSheet
        open={makeupOpen}
        onOpenChange={setMakeupOpen}
        meals={todaysMeals}
        totals={totals}
        targets={dayTargets}
        sampleMeals={sampleMeals}
      />
      <LogWeightSheet
        open={weightOpen}
        onOpenChange={setWeightOpen}
        today={today}
        last={lastWeight}
        fallbackLb={setupLb}
        sample={Boolean(sampleWeight)}
      />
    </div>
  );
}
