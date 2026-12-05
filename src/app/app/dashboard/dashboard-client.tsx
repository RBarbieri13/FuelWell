"use client";

import Link from "next/link";
import { useEffect, useId, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowRight,
  BookOpen,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  Plus,
  UtensilsCrossed,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { CalorieRing } from "@/components/dashboard/calorie-ring";
import { MacroBar } from "@/components/dashboard/macro-bar";
import { QuickActions } from "@/components/dashboard/quick-actions";
import { Card } from "@/components/ui/card";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { MintBlock } from "@/components/ui/mint-block";
import { SplitBar } from "@/components/ui/split-bar";
import { Timeline, TimelineItem, TimelineNow } from "@/components/ui/timeline";
import type { MacroTargets, MacroTotals, MealRecord } from "@/lib/fuelwell-data";
import { usePreviewOnboardingOverride } from "@/lib/preview-onboarding";
import {
  buildCoachVerdict,
  buildScoreContributors,
  calculateHealthScore,
  formatMealType,
  percentOf,
  remaining,
  sumMealItems,
  sumMeals,
} from "@/lib/fuelwell-data";
import { useDayLog } from "@/lib/use-day-log";

const PILL_LINK = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);

const WEEKDAY_FORMAT: Intl.DateTimeFormatOptions = { weekday: "short" };

// The day comes from the device clock, which the server cannot know; reading it
// through an external store renders nothing on the server and the real week
// after hydration instead of a mismatched one.
function subscribeNever() {
  return () => {};
}

function useDeviceDay() {
  return useSyncExternalStore(
    subscribeNever,
    () => new Date().toDateString(),
    () => null
  );
}

function WeekStrip({ className }: { className?: string }) {
  const day = useDeviceDay();
  const today = day ? new Date(day) : null;
  const monday = today ? new Date(today) : null;
  if (today && monday) monday.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, index) => {
    if (!monday) return null;
    const date = new Date(monday);
    date.setDate(monday.getDate() + index);
    return date;
  });

  return (
    <ol aria-label="This week" className={cn("grid grid-cols-7 gap-1", className)}>
      {days.map((date, index) => {
        const isToday = Boolean(date && today && date.toDateString() === today.toDateString());
        return (
          <li
            key={index}
            aria-current={isToday ? "date" : undefined}
            className={cn(
              "mx-auto flex w-full max-w-11 flex-col items-center gap-1 rounded-full py-1.5",
              isToday ? "bg-primary-950 text-white" : "text-ink-muted"
            )}
          >
            <span className={cn("text-[11px] font-semibold leading-none", isToday && "text-white/78")}>
              {date ? date.toLocaleDateString(undefined, WEEKDAY_FORMAT) : "\u00a0"}
            </span>
            <span className="text-[15px] font-bold leading-none">
              {date ? date.getDate() : "\u00a0"}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function getTimeGreeting(now: Date) {
  const hour = now.getHours();
  const weekday = now.toLocaleDateString(undefined, { weekday: "long" });
  if (hour < 5) return { salutation: "Good evening", tagline: `${weekday} · time to wind down` };
  if (hour < 12) return { salutation: "Good morning", tagline: `${weekday} · fuel up for the day` };
  if (hour < 17) return { salutation: "Good afternoon", tagline: `${weekday} · keep the momentum` };
  return { salutation: "Good evening", tagline: `${weekday} · time to wind down` };
}

// router.refresh re-runs the dashboard's server reads; a link to the URL the
// user is already on is not guaranteed to.
// An error boundary only clears through its own retry; router.refresh alone
// re-fetches the page but leaves the boundary showing this card.
export function DashboardRetryButton({ retry }: { retry?: () => void }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button type="button" variant="secondary" className="mt-5" disabled={pending} onClick={() => startTransition(() => (retry ? retry() : router.refresh()))}>
      {pending ? "Trying again…" : "Try again"}
    </Button>
  );
}

interface DashboardClientProps {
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
  displayName,
  targets,
  fallbackTotals,
  meals,
  onboardingComplete,
  goal,
  dietaryPreference,
  allergies,
  activityUnavailable = false,
}: DashboardClientProps) {
  const previewOverride = usePreviewOnboardingOverride();
  const [setupCompleteBanner, setSetupCompleteBanner] = useState(false);

  useEffect(() => {
    // Both the URL check and the cleanup live inside the frame callback so a
    // StrictMode double-invoke (which cancels the first frame) still sees the
    // completion param on the second run.
    const frame = requestAnimationFrame(() => {
      const params = new URLSearchParams(window.location.search);
      if (params.get("setup") !== "complete" && params.get("preview") !== "new-user-complete") {
        return;
      }
      setSetupCompleteBanner(true);
      params.delete("setup");
      params.delete("preview");
      const query = params.toString();
      window.history.replaceState(
        null,
        "",
        window.location.pathname + (query ? `?${query}` : "")
      );
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  const effectiveDisplayName =
    previewOverride?.data?.displayName?.trim() || displayName;
  const effectiveTargets: MacroTargets = {
    calories: Number(previewOverride?.macros?.calories) || targets.calories,
    protein: Number(previewOverride?.macros?.protein) || targets.protein,
    carbs: Number(previewOverride?.macros?.carbs) || targets.carbs,
    fat: Number(previewOverride?.macros?.fat) || targets.fat,
  };
  const effectiveGoal = previewOverride?.data?.goal || goal;
  const effectiveDietaryPreference =
    previewOverride?.data?.dietaryPreference || dietaryPreference;
  const effectiveAllergies = previewOverride?.data?.allergies ?? allergies;
  const effectiveOnboardingComplete = onboardingComplete || Boolean(previewOverride);

  // Live client store wins for today's view: meals logged from Log or Coach
  // chat update these totals immediately (D-gate). Server meals are the
  // fallback for first paint / signed-in history.
  const { meals: liveMeals } = useDayLog();
  const todaysMeals = liveMeals.length > 0 ? liveMeals : meals;
  const totals = sumMeals(todaysMeals, fallbackTotals);
  const hasLoggedToday = totals.calories > 0;
  const contributors = buildScoreContributors(totals, effectiveTargets, todaysMeals.length);
  const healthScore = calculateHealthScore(contributors);
  const coachVerdict = buildCoachVerdict(totals, effectiveTargets, todaysMeals.length);
  const { salutation, tagline } = getTimeGreeting(new Date());
  const caloriePercent = percentOf(totals.calories, effectiveTargets.calories);

  const nowStatus = `${remaining(totals.calories, effectiveTargets.calories).toLocaleString()} kcal · ${remaining(
    totals.protein,
    effectiveTargets.protein
  )}g protein left`;
  const dinnerOpen = !todaysMeals.some((meal) => meal.mealType === "dinner");

  // Phone stacks one column in the README 9.1 order (week, header, fuel card,
  // day, health score); from md the two wrappers become the README 10 columns.
  // The wrappers are `contents` on phone so `order` can interleave them.
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:grid md:grid-cols-[minmax(0,1fr)_352px] md:items-start md:gap-10 md:px-9 md:pt-8">
      <div className="contents md:flex md:min-w-0 md:flex-col md:gap-5">
        <header className="order-2 min-w-0 md:order-none">
          {/* "Today" is its own element: the iOS UI tests wait for a label that is exactly "Today". Not uppercased, so the accessible text matches. */}
          <p className="flex flex-wrap items-baseline gap-x-2 text-[13px] text-ink-muted">
            <span className="font-bold text-primary-700">Today</span>
            <span suppressHydrationWarning>{tagline}</span>
          </p>
          <h1 className="type-display mt-1 text-ink" suppressHydrationWarning>
            {salutation}, {effectiveDisplayName}
          </h1>
          <h2 className="type-verdict mt-2 text-primary-700">
            {hasLoggedToday ? coachVerdict.title : `Hey, ${effectiveDisplayName}. Start with one real input.`}
          </h2>
          <p className="mt-1 text-sm leading-normal text-ink-muted">
            {hasLoggedToday
              ? coachVerdict.body
              : "No meals, workouts, or recovery inputs are logged yet. FuelWell will show the missing pieces instead of inventing green progress."}
          </p>
        </header>

        {(setupCompleteBanner || activityUnavailable || !effectiveOnboardingComplete) && (
          <div className="order-3 flex flex-col gap-3 md:order-none">
            {setupCompleteBanner && (
              <Card padding="sm" role="status">
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 flex-1 text-sm font-semibold text-ink">
                    Setup complete — your plan and targets are live.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSetupCompleteBanner(false)}
                    className="-mr-2 shrink-0"
                  >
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
                  <p className="text-[15px] font-bold leading-snug text-ink">
                    Take the 3-minute setup quiz
                  </p>
                  <p className="mt-0.5 text-sm leading-normal text-ink-muted">
                    Targets, coach context, and meal suggestions all start here.
                  </p>
                </div>
                <span className="hidden min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-primary-700 px-[18px] text-sm font-bold text-white transition-colors group-hover:bg-primary-800 sm:inline-flex">
                  Start
                  <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
                </span>
                <ArrowRight
                  aria-hidden="true"
                  className="size-5 shrink-0 text-primary-700 sm:hidden"
                  strokeWidth={2}
                />
              </Link>
            )}
          </div>
        )}

        <section aria-labelledby="dashboard-day-heading" className="order-5 min-w-0 md:order-none">
          <h2 id="dashboard-day-heading" className="type-eyebrow mb-3 text-primary-700">
            Your day
          </h2>
          <Timeline>
            {todaysMeals.length === 0 ? (
              <TimelineItem state="later" nodeClassName="top-6">
                <EmptyState
                  size="inline"
                  icon={UtensilsCrossed}
                  title="No meals logged yet."
                  description="Add your first meal to unlock today's nutrition detail and plate."
                  secondaryAction={{ label: "Log a meal", href: "/app/log" }}
                />
              </TimelineItem>
            ) : (
              todaysMeals.slice(0, 4).map((meal) => {
                const mealTotals = sumMealItems(meal.items);
                return (
                  <TimelineItem key={meal.id} state="done">
                    <Link
                      href="/app/nutrition"
                      className="fw-press flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3.5 shadow-e2 transition-colors hover:border-primary-200 md:px-[18px]"
                    >
                      <div className="min-w-0 flex-1 md:flex md:items-center md:gap-6">
                        <div className="min-w-0 md:flex-1">
                          <p className="type-eyebrow text-primary-700">
                            {formatMealType(meal.mealType)}
                          </p>
                          <p className="type-card-title mt-1.5 text-ink md:truncate">{meal.name}</p>
                        </div>
                        <div className="mt-2.5 w-[120px] max-w-full md:mt-0 md:shrink-0">
                          <SplitBar
                            protein={mealTotals.protein}
                            carbs={mealTotals.carbs}
                            fat={mealTotals.fat}
                            label={`Protein ${mealTotals.protein} g, carbs ${mealTotals.carbs} g, fat ${mealTotals.fat} g`}
                          />
                          <p className="mt-1.5 hidden text-xs text-ink-muted md:block">
                            P{mealTotals.protein} · C{mealTotals.carbs} · F{mealTotals.fat}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="type-figure whitespace-nowrap text-ink">
                          {mealTotals.calories.toLocaleString()}{" "}
                          <span className="font-sans text-xs font-normal text-ink-muted">kcal</span>
                        </p>
                        <p className="mt-1 whitespace-nowrap text-[11px] text-ink-muted">
                          {mealTotals.protein}g protein
                        </p>
                      </div>
                    </Link>
                  </TimelineItem>
                );
              })
            )}
            <TimelineNow status={nowStatus} />
            <TimelineItem state="open">
              <MintBlock eyebrow={"Today's decision"}>
                {todaysMeals.length > 0 && dinnerOpen && (
                  <Link
                    href="/app/log"
                    className="fw-press mt-3 flex min-h-11 items-center justify-between gap-3 rounded-inner bg-surface px-3.5 py-2.5 ring-1 ring-inset ring-hairline-strong transition-colors hover:bg-primary-50"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-ink">Dinner</span>
                      <span className="block text-xs text-ink-muted">Not logged yet</span>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[13px] font-bold text-primary-700">
                      <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.6} />
                      Log dinner
                    </span>
                  </Link>
                )}
                <Link
                  href={coachVerdict.href}
                  className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md, "mt-3")}
                >
                  {coachVerdict.action}
                  <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
                </Link>
              </MintBlock>
            </TimelineItem>
          </Timeline>
        </section>

        <section aria-labelledby="dashboard-quick-heading" className="order-6 min-w-0 md:order-none">
          <h2 id="dashboard-quick-heading" className="type-eyebrow mb-2.5 text-primary-700">
            Quick actions
          </h2>
          <QuickActions />
        </section>

        <section aria-labelledby="dashboard-deeper-heading" className="order-8 min-w-0 md:order-none">
          <h2 id="dashboard-deeper-heading" className="type-eyebrow mb-2.5 text-primary-700">
            Go deeper
          </h2>
          <ul className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 divide-y divide-hairline-soft">
            <DeepLinkRow
              href="/app/daily-review"
              icon={<ClipboardList className="size-5" strokeWidth={2} />}
              title="Review the full day"
              body="Nutrition, activity, and energy in one ledger."
            />
            <DeepLinkRow
              href="/app/workouts"
              icon={<Dumbbell className="size-5" strokeWidth={2} />}
              title="Plan movement"
              body="Match a workout to today's energy."
            />
            <DeepLinkRow
              href="/app/recipes"
              icon={<BookOpen className="size-5" strokeWidth={2} />}
              title="Find food that fits"
              body="Choose dinner from remaining macros."
            />
            <DeepLinkRow
              href="/app/progress"
              icon={<Activity className="size-5" strokeWidth={2} />}
              title="Check trajectory"
              body="What today changes for the week."
            />
          </ul>
        </section>

        <p className="order-9 text-xs leading-normal text-ink-muted md:order-none">
          Profile context: goal {effectiveGoal}, diet {effectiveDietaryPreference}
          {effectiveAllergies.length > 0 ? `, allergies ${effectiveAllergies.join(", ")}` : ""}.
        </p>
      </div>

      <div className="contents md:flex md:min-w-0 md:flex-col md:gap-4">
        <WeekStrip className="order-1 md:order-none" />

        <section
          aria-labelledby="dashboard-plate-heading"
          data-testid="dashboard-fuel-card"
          className="order-4 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:order-none md:p-[22px]"
        >
          <h2 id="dashboard-plate-heading" className="sr-only">
            {"Today's plate"}
          </h2>
          <div className="flex items-center gap-4 md:gap-5">
            <MealMakeupHover meals={todaysMeals}>
              <CalorieRing consumed={totals.calories} target={effectiveTargets.calories} emphasis="compact" />
            </MealMakeupHover>
            <div className="min-w-0 text-[13px] leading-[1.7] text-ink-muted">
              <p>
                <span className="font-bold text-ink">{totals.calories.toLocaleString()}</span> eaten
              </p>
              <p>
                <span className="font-bold text-ink">{effectiveTargets.calories.toLocaleString()}</span> target
              </p>
              <p className={cn("font-bold", caloriePercent > 100 ? "text-accent-700" : "text-primary-700")}>
                {caloriePercent}% of calories eaten
              </p>
              <p className="mt-1 text-xs leading-normal">
                Calculated from {todaysMeals.length} logged {todaysMeals.length === 1 ? "meal" : "meals"} only.
              </p>
            </div>
          </div>

          <div className="mt-[18px] space-y-3">
            <MacroBar label="Protein" current={totals.protein} target={effectiveTargets.protein} color="var(--color-macro-protein)" />
            <MacroBar label="Carbs" current={totals.carbs} target={effectiveTargets.carbs} color="var(--color-macro-carbs)" />
            <MacroBar label="Fat" current={totals.fat} target={effectiveTargets.fat} color="var(--color-macro-fat)" />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            {hasLoggedToday && (
              <>
                <EnergyStat
                  label="Calories left"
                  value={remaining(totals.calories, effectiveTargets.calories).toLocaleString()}
                  href="/app/nutrition"
                />
                <EnergyStat
                  label="Protein left"
                  value={`${remaining(totals.protein, effectiveTargets.protein)}g`}
                  href="/app/nutrition"
                />
              </>
            )}
            <Link href="/app/nutrition" className={cn(PILL_LINK, "col-span-2")}>
              Open meal breakdown
              <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
            </Link>
          </div>
        </section>

        <section
          aria-labelledby="dashboard-score-heading"
          className="order-7 rounded-card border border-hairline bg-surface px-[18px] py-4 shadow-e2 md:order-none"
        >
          <h2 id="dashboard-score-heading" className="sr-only">
            {"Today's focus"}
          </h2>
          <Link
            href="/app/dashboard/score"
            className="fw-press -mx-2 -mt-1 flex min-h-11 items-center justify-between gap-3 rounded-inner px-2 transition-colors hover:bg-page"
          >
            <span className="text-sm font-bold text-ink">Health score</span>
            <span className="flex items-center gap-1.5">
              <span className="type-figure text-[26px] text-ink">
                {healthScore !== null ? healthScore : "--"}
                {healthScore !== null && (
                  <span className="font-sans text-[13px] font-semibold tracking-normal text-ink-muted">/100</span>
                )}
              </span>
              <ChevronRight aria-hidden="true" className="size-4 text-primary-700" strokeWidth={2.25} />
            </span>
          </Link>
          <ul className="mt-2 grid grid-cols-3 gap-1.5">
            {contributors.map((contributor) => (
              <li key={contributor.key} className="min-w-0">
                <div aria-hidden="true" className="h-[9px] overflow-hidden rounded-full bg-track">
                  {contributor.score !== null && (
                    <div
                      className="h-full rounded-full bg-primary-500"
                      style={{ width: `${Math.min(Math.max(contributor.score, 0), 100)}%` }}
                    />
                  )}
                </div>
                <Link
                  href={contributor.href}
                  className="-mx-1 mt-1 flex min-h-11 flex-col rounded-inner px-1 py-1 transition-colors hover:bg-page"
                >
                  <span className="text-xs font-semibold text-ink">{contributor.label}</span>
                  <span className="order-last text-xs leading-snug text-ink-muted">{contributor.status}</span>
                  <span className="text-xs text-ink-muted">
                    {contributor.score !== null ? (
                      <span className="font-bold text-ink">{contributor.score}</span>
                    ) : (
                      "No inputs"
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

function MealMakeupHover({
  meals,
  children,
}: {
  meals: MealRecord[];
  children: ReactNode;
}) {
  const mealTypes = ["breakfast", "lunch", "dinner"] as const;
  const [open, setOpen] = useState(false);
  const panelId = `${useId().replace(/[^a-zA-Z0-9]/g, "")}-meal-makeup`;

  return (
    <div className="relative flex shrink-0 flex-col items-center justify-center">
      {/* Visibility is driven only by `open` — a hover-only reveal would show
          the panel to pointer users while aria-expanded still said collapsed. */}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Show meal makeup breakdown"
        className="fw-press rounded-full"
      >
        {children}
      </button>
      <p className="mt-1.5 max-w-28 text-center text-xs leading-snug text-ink-muted md:max-w-33">
        Tap the ring for meal makeup
      </p>
      <div
        id={panelId}
        aria-hidden={!open}
        className={cn(
          "absolute left-0 top-[calc(100%+0.5rem)] z-20 w-[min(22rem,calc(100vw-4rem))] rounded-card border border-hairline bg-surface p-4 text-left shadow-e4 transition duration-150 ease-out-soft md:left-1/2 md:-translate-x-1/2",
          open
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none translate-y-3 opacity-0"
        )}
      >
        <div className="mb-3 min-w-0">
          <p className="text-sm font-bold text-ink">Meal makeup</p>
          <p className="text-xs text-ink-muted">Breakfast, lunch, and dinner counted today</p>
        </div>

        <ul className="divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
          {mealTypes.map((mealType) => {
            const meal = meals.find((entry) => entry.mealType === mealType);
            const mealTotals = meal ? sumMealItems(meal.items) : null;

            return (
              <li key={mealType} className="px-3 py-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">{formatMealType(mealType)}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {meal ? meal.items.map((item) => item.name).join(", ") : "Not logged yet"}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-bold text-ink">
                      {mealTotals ? `${mealTotals.calories.toLocaleString()} kcal` : "--"}
                    </p>
                    <p className="text-xs font-semibold text-primary-700">
                      {mealTotals ? `${mealTotals.protein}g protein` : "open"}
                    </p>
                  </div>
                </div>
                {mealTotals && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700">
                      {mealTotals.protein}g pro
                    </span>
                    <span className="rounded-full bg-lemon-50 px-2.5 py-1 text-xs font-bold text-lemon-700">
                      {mealTotals.carbs}g carb
                    </span>
                    <span className="rounded-full bg-accent-50 px-2.5 py-1 text-xs font-bold text-accent-700">
                      {mealTotals.fat}g fat
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function EnergyStat({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link
      href={href}
      aria-label={`${label}: ${value}. Open nutrition detail.`}
      className="fw-press flex min-h-11 min-w-0 items-center justify-between gap-2 rounded-inner bg-page px-3 py-2.5 transition-colors hover:bg-primary-50"
    >
      <span className="min-w-0">
        <span className="type-figure block text-[19px] text-ink">{value}</span>
        <span className="mt-1 block text-xs font-semibold text-ink-muted">{label}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-primary-700" strokeWidth={2.25} />
    </Link>
  );
}

function DeepLinkRow({
  href,
  icon,
  title,
  body,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  body: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-page"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span aria-hidden="true" className="shrink-0 text-primary-700">
            {icon}
          </span>
          <span className="min-w-0">
            <span className="block text-[15px] font-semibold leading-snug text-ink">{title}</span>
            <span className="block text-xs leading-normal text-ink-muted">{body}</span>
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-primary-700" strokeWidth={2} />
      </Link>
    </li>
  );
}
