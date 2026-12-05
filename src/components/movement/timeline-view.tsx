"use client";

import { useMemo, useState } from "react";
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
import type { WorkoutEntry } from "@/lib/coach/types";
import { todayIsoDate } from "@/lib/fuelwell-data";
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
  detail: string;
  kind: Kind;
  figure?: { value: string; unit: string };
  source: "Sample" | ActivitySourceLabel;
  origin?: ActivitySourceOrigin;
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

const sampleTimeline: TimelineEntry[] = [
  { id: "sample-breakfast", time: "7:20 AM", minutes: 7 * 60 + 20, title: "Breakfast logged", detail: "Protein-forward meal", kind: "meal", figure: { value: "31g", unit: "protein" }, source: "Sample", status: "done", href: "/app/log" },
  { id: "sample-walk", time: "10:45 AM", minutes: 10 * 60 + 45, title: "Walk detected", detail: "1.8 mi easy", kind: "walk", figure: { value: "24", unit: "min" }, source: "Sample", status: "done", href: "/app/fitness" },
  { id: "sample-lunch", time: "12:30 PM", minutes: 12 * 60 + 30, title: "Lunch gap", detail: "Carbs light before training", kind: "meal", source: "Sample", status: "watch", action: { label: "Log", href: "/app/log" } },
  { id: "sample-planned", time: "5:30 PM", minutes: 17 * 60 + 30, title: "Planned workout", detail: "Zone 2 ride", kind: "ride", source: "Sample", status: "next", action: { label: "Start", href: "/app/workouts/zone-2-ride/live" } },
];

/** Sample week for the preview user; today's bar is the live log. */
function clockNow() {
  return Date.now();
}

const SAMPLE_WEEK = [42, 28, 0, 55, 25, 34];
const DAILY_TARGET = 30;

function kindOf(workout: WorkoutEntry): Kind {
  const text = `${workout.category} ${workout.name}`.toLowerCase();
  if (/walk|hike|errand/.test(text)) return "walk";
  if (/ride|bike|cycl|run|swim|row|cardio/.test(text)) return "ride";
  if (/mobility|yoga|stretch|pilates/.test(text)) return "mobility";
  return "workout";
}

function loggedTimelineEntries(workouts: WorkoutEntry[]): TimelineEntry[] {
  return workouts.map((workout) => {
    const loggedAt = new Date(workout.loggedAt);
    const calories = Math.round(workout.calories ?? 0);
    const source = activitySource(workout);
    return {
      id: workout.id,
      time: loggedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }),
      minutes: loggedAt.getHours() * 60 + loggedAt.getMinutes(),
      title: workout.name,
      detail: `${workout.category}${calories > 0 ? ` · ${calories} active kcal` : ""}`,
      kind: kindOf(workout),
      figure: { value: String(workout.durationMin), unit: "min" },
      source: source.label,
      origin: source.origin,
      status: "done",
      href: "/app/fitness",
    };
  });
}

const originVariant = { logged: "success", manual: "info", estimated: "warning" } as const;

function SourceBadge({ children, origin }: { children: string; origin?: ActivitySourceOrigin }) {
  const variant = origin ? originVariant[origin] : "warning";
  return (
    <Badge variant={variant} size="sm" className="whitespace-nowrap">
      {children}
    </Badge>
  );
}

const secondarySm = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);

function nowLabel() {
  return new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function ActivityTimeline({ entries, showNow }: { entries: TimelineEntry[]; showNow: boolean }) {
  const firstNext = entries.findIndex((entry) => entry.status !== "done");
  const nowAt = showNow ? (firstNext === -1 ? entries.length : entries.findIndex((entry) => entry.status === "next")) : -1;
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
                <span>{entry.detail}</span>
                <SourceBadge origin={entry.origin}>{entry.source}</SourceBadge>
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
            {index === nowAt && <NowMarker />}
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
          <NowMarker />
        </li>
      )}
    </ol>
  );
}

/** Ink, not coral: coral is kept for fat, delete and needs-your-OK. */
function NowMarker() {
  return (
    <div className="flex items-center gap-3 pl-[15px]">
      <span aria-hidden="true" className="relative z-10 size-3 rounded-full bg-ink ring-4 ring-track" />
      <span className="pl-3 text-[11px] font-extrabold uppercase tracking-[0.12em] text-ink">Now</span>
      <span aria-hidden="true" className="h-0.5 flex-1 bg-hairline-strong" />
      <span className="text-[13px] text-ink-muted">{nowLabel()}</span>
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
  const { workouts, persistence, addWorkout, removeWorkout } = useWorkoutLog();
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const goalContext = useGoalContextStore();
  const today = todayIsoDate();
  const history = useWorkoutHistory(today);
  const { showUndo, undoToast } = useUndoToast();
  const [addOpen, setAddOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signal = activitySignalNotice(goalContext.integrationSummary, goalContext.integrationLoaded);
  const ownLog = (preview && persistence.mode === "preview") || (owner && persistence.mode === "authenticated" && persistence.userId === owner);
  const timeline = useMemo(
    () => [...(preview ? sampleTimeline : []), ...loggedTimelineEntries(ownLog ? workouts : [])].sort((a, b) => a.minutes - b.minutes),
    [workouts, preview, ownLog],
  );
  const week = useMemo(() => {
    const strip = weekStrip(today, history.days);
    if (!preview) return strip;
    const pastDays = strip.filter((day) => !day.isToday && !day.isFuture);
    return strip.map((day) => {
      const sampleIndex = pastDays.indexOf(day);
      return sampleIndex >= 0 && day.minutes === 0 ? { ...day, minutes: SAMPLE_WEEK[sampleIndex % SAMPLE_WEEK.length] } : day;
    });
  }, [history.days, preview, today]);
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
            buildManualWorkoutEntry({ option: WALKING, minutes: 30, calories: estimateWorkoutCalories({ met: WALKING.met, minutes: 30 }) }),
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

  const ready = preview || (owner && owner === persistence.userId && persistence.mode === "authenticated");

  const timelineSection = (
    <section className="min-w-0 space-y-3" aria-labelledby="todays-timeline">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="todays-timeline" className="font-heading text-[24px] text-ink">
          Today’s timeline
        </h2>
        {ready && timeline.length > 0 && (
          <span className="text-[13px] text-ink-muted">
            {doneCount} done{plannedCount ? ` · ${plannedCount} planned` : ""}
          </span>
        )}
      </div>
      {quickAdd}
      {signalNotice}
      {error && (
        <p role="alert" className="rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-sm text-accent-700">
          Not saved. {error}
        </p>
      )}
      {persistence.status === "error" && !preview ? (
        <p role="alert" className="rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-3 text-sm text-accent-700">
          Activity is unavailable. Refresh to try again.
        </p>
      ) : !ready ? (
        <p role="status" className="text-sm text-ink-muted">
          Loading activity…
        </p>
      ) : timeline.length ? (
        <ActivityTimeline entries={timeline} showNow={preview} />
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
          <WeekChart days={week} sample={preview} />
          {preview && <NextStep />}
        </div>
        <div className="min-w-0 lg:order-1">{timelineSection}</div>
      </div>
      <Sheet open={addOpen} onOpenChange={setAddOpen} eyebrow="Add to today" title="What did you do?" closeLabel="Close add activity">
        <LogActivityCard
          recentNames={[...workouts].reverse().map((entry) => entry.name)}
          onAdd={addWithUndo}
          onAdded={() => setAddOpen(false)}
        />
      </Sheet>
      {undoToast}
    </>
  );
}
