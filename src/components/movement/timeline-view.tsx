"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bike,
  ChevronRight,
  Clock3,
  Dumbbell,
  Footprints,
  HeartPulse,
  Plus,
  ShieldCheck,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import { Badge, Tag } from "@/components/ui/badge";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useUndoToast } from "@/components/ui/toast";
import { LogActivityCard } from "@/components/workouts/log-activity-card";
import {
  activitySignalNotice,
  activitySource,
  type ActivitySourceLabel,
  type ActivitySourceOrigin,
} from "@/app/app/activity/timeline-source";
import { buildActivityLog, useActivitySource, type ActivityRecord } from "@/components/daily-detail/activity-log";
import type { WorkoutEntry } from "@/lib/coach/types";
import { formatMealType, todayIsoDate, type MealRecord } from "@/lib/fuelwell-data";
import { useDayLog } from "@/lib/use-day-log";
import { useLatestWeight } from "@/lib/latest-weight";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { useWorkoutLog } from "@/lib/use-workout-log";
import { cn } from "@/lib/utils/cn";
import { MANUAL_ACTIVITY_OPTIONS, buildManualWorkoutEntry, estimateWorkoutCalories } from "@/lib/workout-estimates";
import { repeatCandidates, useWorkoutHistory, weekStrip, type WeekDay } from "@/lib/workout-history";

type Kind = "meal" | "walk" | "ride" | "workout" | "mobility";

type TimelineEntry = {
  id: string;
  time: string;
  minutes: number;
  title: string;
  /** Small line above the title, e.g. "Walk" or "Breakfast". */
  kindLabel: string;
  kind: Kind;
  figure?: { value: string; unit: string };
  badge?: { label: ActivitySourceLabel; origin: ActivitySourceOrigin };
  status: "done" | "watch" | "next";
  href?: string;
  action?: { label: string; href: string };
};

const KIND_ICON: Record<Kind, LucideIcon> = {
  meal: UtensilsCrossed,
  walk: Footprints,
  ride: Bike,
  workout: Dumbbell,
  mobility: HeartPulse,
};

const LUNCH_GAP_AT = 12 * 60 + 30;

/** Sample week for the default sample user; today's bar is the live log. */
function clockNow() {
  return Date.now();
}

const SAMPLE_WEEK = [42, 28, 0, 55, 25, 34];
const DAILY_TARGET = 30;

function kindOf(text: string): Kind {
  const lower = text.toLowerCase();
  if (/walk|hike|errand/.test(lower)) return "walk";
  if (/ride|bike|cycl|run|swim|row|cardio/.test(lower)) return "ride";
  if (/mobility|yoga|stretch|pilates/.test(lower)) return "mobility";
  return "workout";
}

const KIND_LABEL: Record<Kind, string> = { meal: "Meal", walk: "Walk", ride: "Cardio", workout: "Workout", mobility: "Mobility" };

function clockOf(iso: string) {
  const date = new Date(iso);
  return { minutes: date.getHours() * 60 + date.getMinutes(), time: date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) };
}

/**
 * Today's rows in clock order: meals from the day log, activity from the same
 * record list Totals and Daily review read, and a lunch gap once lunchtime has
 * passed with meals logged but no lunch. Planned rows stay "next" even when
 * their time has passed; the NOW line is placed by clock, not by status.
 */
export function buildTimeline({
  meals,
  records,
  workouts,
  nowMinutes,
}: {
  meals: MealRecord[];
  records: ActivityRecord[];
  workouts: WorkoutEntry[];
  nowMinutes: number | null;
}): TimelineEntry[] {
  const byId = new Map(workouts.map((workout) => [workout.id, workout]));
  const mealRows = meals.map((meal): TimelineEntry => {
    const at = clockOf(meal.loggedAt);
    const protein = Math.round(meal.items.reduce((sum, item) => sum + item.protein, 0));
    return {
      id: `meal-${meal.id}`,
      time: at.time,
      minutes: at.minutes,
      title: meal.name,
      kindLabel: formatMealType(meal.mealType),
      kind: "meal",
      figure: { value: `${protein}g`, unit: "protein" },
      status: "done",
      href: "/app/log",
    };
  });
  const activityRows = records.map((record): TimelineEntry => {
    const planned = record.source === "Planned";
    const workout = byId.get(record.id);
    const kind = record.type === "walk" ? "walk" : record.type === "mobility" ? "mobility" : kindOf(`${record.title} ${record.subtitle}`);
    const source = workout ? activitySource(workout) : null;
    return {
      id: record.id,
      time: record.time,
      minutes: record.clock,
      title: record.title,
      kindLabel: planned ? "Planned" : KIND_LABEL[kind],
      kind,
      figure: planned ? undefined : { value: String(Number.parseInt(record.duration, 10) || 0), unit: "min" },
      badge: source ? { label: source.label, origin: source.origin } : undefined,
      status: planned ? "next" : "done",
      href: planned ? undefined : "/app/fitness",
      action: planned && record.workoutHref ? { label: "Start", href: `${record.workoutHref}/live` } : undefined,
    };
  });
  const rows = [...mealRows, ...activityRows];
  const hasLunch = meals.some((meal) => meal.mealType === "lunch");
  if (meals.length > 0 && !hasLunch && nowMinutes !== null && nowMinutes >= 13 * 60) {
    rows.push({
      id: "lunch-gap",
      time: "12:30 PM",
      minutes: LUNCH_GAP_AT,
      title: "Lunch gap",
      kindLabel: "No lunch logged",
      kind: "meal",
      status: "watch",
      action: { label: "Log", href: "/app/log" },
    });
  }
  return rows.sort((first, second) => first.minutes - second.minutes);
}

/** Index of the first row after now; rows.length puts NOW at the end. */
export function nowIndex(entries: Pick<TimelineEntry, "minutes">[], nowMinutes: number) {
  const index = entries.findIndex((entry) => entry.minutes > nowMinutes);
  return index === -1 ? entries.length : index;
}

function subscribeMinute(onChange: () => void) {
  const timer = setInterval(onChange, 30_000);
  return () => clearInterval(timer);
}

function minuteOfDay() {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

/** Null on the server so the NOW line only draws once the device clock is known. */
function useMinuteOfDay() {
  return useSyncExternalStore(subscribeMinute, minuteOfDay, () => null);
}

const originVariant = { logged: "success", manual: "info", estimated: "warning" } as const;

function SourceBadge({ children, origin }: { children: string; origin: ActivitySourceOrigin }) {
  const variant = originVariant[origin];
  return (
    <Badge variant={variant} size="sm" className="whitespace-nowrap">
      {children}
    </Badge>
  );
}

const secondarySm = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);

function nowLabel(minutes: number) {
  const at = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
  return at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function ActivityTimeline({ entries, nowMinutes }: { entries: TimelineEntry[]; nowMinutes: number | null }) {
  const nowAt = nowMinutes === null ? -1 : nowIndex(entries, nowMinutes);
  return (
    <ol className="relative flex flex-col gap-3 before:absolute before:bottom-6 before:left-[21px] before:top-6 before:w-0.5 before:bg-hairline-strong">
      {entries.map((entry, index) => {
        const Icon = KIND_ICON[entry.kind];
        const done = entry.status === "done";
        const card = (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-ink-muted">
                <time>{entry.time}</time>
                <span aria-hidden="true">·</span>
                <span>{entry.kindLabel}</span>
                {entry.badge && <SourceBadge origin={entry.badge.origin}>{entry.badge.label}</SourceBadge>}
              </span>
              <span className="mt-0.5 block text-[16px] font-semibold text-ink">{entry.title}</span>
            </span>
            {entry.figure && (
              <span className="shrink-0 text-right">
                <span className="block font-heading text-[22px] leading-none text-ink">{entry.figure.value}</span>
                <span className="block text-[12px] text-ink-muted">{entry.figure.unit}</span>
              </span>
            )}
          </>
        );
        return (
          <li key={entry.id} className="relative flex flex-col gap-3">
            {index === nowAt && <NowMarker minutes={nowMinutes} />}
            <div className="flex items-start gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "relative z-10 mt-1 flex size-11 shrink-0 items-center justify-center rounded-full",
                  done && "bg-primary-700 text-white",
                  entry.status === "watch" && "border-2 border-lemon-500 bg-surface text-lemon-700",
                  entry.status === "next" && "border-2 border-primary-500 bg-surface text-primary-700",
                )}
              >
                <Icon className="size-5" strokeWidth={2} />
              </span>
              <div
                className={cn(
                  "flex min-h-16 min-w-0 flex-1 items-center gap-3 rounded-card px-4 py-3",
                  entry.status === "next" ? "bg-transparent" : "border border-hairline bg-surface shadow-e1",
                )}
              >
                {entry.href ? (
                  <Link href={entry.href} className="flex min-w-0 flex-1 items-center gap-3">
                    {card}
                  </Link>
                ) : (
                  card
                )}
                {entry.action && (
                  <Link href={entry.action.href} className={cn(secondarySm, "shrink-0 px-4")} aria-label={`${entry.action.label} ${entry.title}`}>
                    {entry.action.label}
                  </Link>
                )}
              </div>
            </div>
          </li>
        );
      })}
      {nowAt === entries.length && (
        <li className="relative">
          <NowMarker minutes={nowMinutes} />
        </li>
      )}
    </ol>
  );
}

/** Ink, not coral: coral is kept for fat, delete and needs-your-OK. */
function NowMarker({ minutes }: { minutes: number | null }) {
  return (
    <div className="flex items-center gap-3 pl-[15px]">
      <span aria-hidden="true" className="relative z-10 size-3 rounded-full bg-ink ring-4 ring-track" />
      <span className="pl-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink">Now</span>
      <span aria-hidden="true" className="h-0.5 flex-1 bg-hairline-strong" />
      <span className="text-[13px] text-ink-muted">{minutes === null ? "" : nowLabel(minutes)}</span>
    </div>
  );
}

function WeekChart({ days, sample }: { days: WeekDay[]; sample: boolean }) {
  const total = days.reduce((sum, day) => sum + day.minutes, 0);
  const goal = DAILY_TARGET * 7;
  const top = Math.max(DAILY_TARGET * 1.6, ...days.map((day) => day.minutes));
  return (
    <section aria-labelledby="week-minutes" className="rounded-card border border-hairline bg-surface p-4 shadow-e2">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="week-minutes" className="text-[14px] text-ink-muted">
            Active minutes this week
          </h2>
          <p className="font-heading text-[32px] leading-tight text-ink">
            {total}
            <span className="ml-1.5 font-sans text-[15px] text-ink-muted">of {goal} min</span>
          </p>
        </div>
        {sample && <Tag variant="warning">Sample</Tag>}
      </div>
      <div className="relative mt-3 h-28" role="img" aria-label={days.map((day) => `${day.isToday ? "Today" : day.label} ${day.minutes} min`).join(", ")}>
        <div
          aria-hidden="true"
          className="absolute inset-x-0 border-t-2 border-dashed border-primary-300"
          style={{ bottom: `${(DAILY_TARGET / top) * 100}%` }}
        >
          <span className="absolute -top-3.5 right-0 rounded-full bg-surface px-2 text-[12px] font-bold text-primary-700 ring-1 ring-hairline">
            Target {DAILY_TARGET}/day
          </span>
        </div>
        <div aria-hidden="true" className="absolute inset-0 flex items-end gap-2 border-b border-hairline-strong">
          {days.map((day) => (
            <span
              key={day.date}
              className={cn(
                "flex-1 rounded-t-[10px]",
                day.isToday ? "bg-teal-500 ring-2 ring-ink" : day.minutes > 0 ? "bg-teal-200" : "bg-track",
              )}
              style={{ height: `${Math.max(4, (day.minutes / top) * 100)}%` }}
            />
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="mt-1.5 flex gap-2">
        {days.map((day) => (
          <span key={day.date} className={cn("flex-1 text-center text-[12px]", day.isToday ? "font-bold text-ink" : "text-ink-muted")}>
            {day.isToday ? "Today" : day.label}
          </span>
        ))}
      </div>
    </section>
  );
}

function NextStep() {
  return (
    <section aria-labelledby="next-step" className="rounded-card border border-mint-line bg-mint-block p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="next-step" className="type-eyebrow text-primary-700">
          Next step
        </h2>
        <span className="rounded-full bg-surface px-3 py-1 text-[13px] font-bold text-ink">Medium confidence</span>
      </div>
      <p className="mt-2 font-heading text-[22px] leading-snug text-ink">Get 25-35g protein within two hours after training.</p>
      <Link href="/app/log" className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "mt-3 min-h-12 w-full")}>
        Log post-workout protein
        <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
      </Link>
      <ul className="mt-2.5 flex flex-col gap-2">
        <li className="flex min-h-12 items-center gap-3 rounded-inner bg-surface px-3.5 py-2.5 text-[15px] text-ink">
          <Clock3 aria-hidden="true" className="size-5 shrink-0" strokeWidth={2} />
          <span className="flex min-w-0 flex-1 flex-col min-[400px]:flex-row min-[400px]:items-center min-[400px]:gap-3">
            <span className="min-w-0 flex-1">Keep the ride conversational</span>
            <span className="text-[13px] text-ink-muted min-[400px]:max-w-[9rem] min-[400px]:text-right">+35-50g carbs to push</span>
          </span>
        </li>
        <li>
          <Link href="/app/recovery" className="flex min-h-12 items-center gap-3 rounded-inner bg-surface px-3.5 py-2.5 text-[15px] text-ink">
            <ShieldCheck aria-hidden="true" className="size-5 shrink-0" strokeWidth={2} />
            <span className="min-w-0 flex-1">Add soreness tonight</span>
            <ChevronRight aria-hidden="true" className="size-5" strokeWidth={2} />
          </Link>
        </li>
      </ul>
      <Link href="/app/workouts" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "mt-2.5 min-h-12 w-full")}>
        <Bike aria-hidden="true" className="size-4" strokeWidth={2.2} />
        Choose a workout
      </Link>
      <p className="mt-2 text-[12px] text-ink-muted">Sample advice for the preview.</p>
    </section>
  );
}

const WALKING = MANUAL_ACTIVITY_OPTIONS.find((option) => option.id === "walking") ?? MANUAL_ACTIVITY_OPTIONS[0];

export function TimelineView() {
  const { workouts, addWorkout, removeWorkout } = useWorkoutLog();
  const source = useActivitySource();
  const { logState } = source;
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const dayLog = useDayLog();
  const goalContext = useGoalContextStore();
  const today = todayIsoDate();
  const history = useWorkoutHistory(today);
  const { weight } = useLatestWeight();
  const nowMinutes = useMinuteOfDay();
  const { showUndo, undoToast } = useUndoToast();
  const [addOpen, setAddOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signal = activitySignalNotice(goalContext.integrationSummary, goalContext.integrationLoaded);
  const sampleDay = source.includeSamples;
  const ownMeals =
    (preview && dayLog.persistence.mode === "preview") ||
    (owner !== null && dayLog.persistence.mode === "authenticated" && dayLog.persistence.userId === owner);
  const records = useMemo(() => buildActivityLog(source), [source]);
  const timeline = useMemo(
    () => buildTimeline({ meals: ownMeals ? dayLog.meals : [], records, workouts: source.workouts, nowMinutes }),
    [ownMeals, dayLog.meals, records, source.workouts, nowMinutes],
  );
  const week = useMemo(() => {
    const strip = weekStrip(today, history.days);
    if (!sampleDay) return strip;
    const pastDays = strip.filter((day) => !day.isToday && !day.isFuture);
    return strip.map((day) => {
      const sampleIndex = pastDays.indexOf(day);
      return sampleIndex >= 0 && day.minutes === 0 ? { ...day, minutes: SAMPLE_WEEK[sampleIndex % SAMPLE_WEEK.length] } : day;
    });
  }, [history.days, sampleDay, today]);
  const repeat = repeatCandidates(today, history.days, 1)[0];
  const doneCount = timeline.filter((entry) => entry.status === "done").length;
  const plannedCount = timeline.filter((entry) => entry.status === "next").length;

  const addWithUndo = async (entry: WorkoutEntry) => {
    setError(null);
    const result = await addWorkout(entry);
    if (result.ok) {
      showUndo(`${entry.name}, ${entry.durationMin} min added`, () => {
        void removeWorkout(entry.id).then((undone) => !undone.ok && setError(undone.error));
      });
    } else {
      setError(result.error);
    }
    return result;
  };

  const quickAdd = (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="secondary"
        onClick={() =>
          void addWithUndo(
            buildManualWorkoutEntry({ option: WALKING, minutes: 30, calories: estimateWorkoutCalories({ met: WALKING.met, minutes: 30, weightKg: weight?.kg }) }),
          )
        }
      >
        <Footprints aria-hidden="true" className="size-4" strokeWidth={2.2} />
        Walk 30 min
      </Button>
      {repeat && (
        <Button
          variant="secondary"
          onClick={() => void addWithUndo({ ...repeat.entry, id: `repeat-${clockNow()}`, loggedAt: new Date().toISOString() })}
        >
          <Bike aria-hidden="true" className="size-4" strokeWidth={2.2} />
          Repeat {repeat.entry.name.toLowerCase()}
        </Button>
      )}
      <Button variant="secondary" onClick={() => setAddOpen(true)}>
        <Plus aria-hidden="true" className="size-4" strokeWidth={2.2} />
        Other
      </Button>
    </div>
  );

  const signalNotice = signal ? (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-inner border border-hairline bg-surface px-3.5 py-3">
      <span className="text-sm font-bold text-ink">{signal.title}</span>
      <Badge variant="neutral" size="sm" dot>
        {signal.label}
      </Badge>
      <p className="w-full text-sm leading-normal text-ink-muted">{signal.detail}</p>
    </div>
  ) : null;

  const ready = logState === "ready";

  const timelineSection = (
    <section className="min-w-0 space-y-3" aria-labelledby="todays-timeline">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="todays-timeline" className="font-heading text-[24px] text-ink">
          Today’s timeline
        </h2>
        {ready && timeline.length > 0 && (
          <span className="flex items-center gap-2 text-[13px] text-ink-muted">
            {doneCount} done{plannedCount ? ` · ${plannedCount} planned` : ""}
            {sampleDay && <Tag variant="warning">Sample</Tag>}
          </span>
        )}
      </div>
      {quickAdd}
      {signalNotice}
      {error && (
        <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          Not saved. {error}
        </p>
      )}
      {logState === "unavailable" ? (
        <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
          Activity is unavailable. Refresh to try again.
        </p>
      ) : !ready ? (
        <p role="status" className="text-sm text-ink-muted">
          Loading activity…
        </p>
      ) : timeline.length ? (
        <ActivityTimeline entries={timeline} nowMinutes={nowMinutes} />
      ) : (
        <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center text-sm text-ink-muted">
          Your timeline will show the workouts and activities you log today.
        </p>
      )}
    </section>
  );

  return (
    <>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4 lg:order-2">
          <WeekChart days={week} sample={sampleDay} />
          {sampleDay && <NextStep />}
        </div>
        <div className="min-w-0 lg:order-1">{timelineSection}</div>
      </div>
      <Sheet open={addOpen} onOpenChange={setAddOpen} eyebrow="Add to today" title="What did you do?" closeLabel="Close add activity">
        <LogActivityCard
          recentNames={[...workouts].reverse().map((entry) => entry.name)}
          onAdd={addWithUndo}
          onAdded={() => setAddOpen(false)}
          search
        />
      </Sheet>
      {undoToast}
    </>
  );
}
