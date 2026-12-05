"use client";

import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import Link from "next/link";
import { Fragment, useMemo } from "react";
import {
  ArrowRight,
  Bike,
  Clock3,
  Info,
  ShieldCheck,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListCard } from "@/components/ui/list-card";
import { SectionHeader } from "@/components/ui/section-header";
import { StatTile } from "@/components/ui/stat-tile";
import { Timeline, TimelineItem, TimelineNow } from "@/components/ui/timeline";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import { useWorkoutLog } from "@/lib/use-workout-log";
import type { WorkoutEntry } from "@/lib/coach/types";
import { useGoalContextStore } from "@/lib/use-goal-context";
import { activitySignalNotice, activitySource, type ActivitySourceLabel, type ActivitySourceOrigin } from "./timeline-source";

const activitySummary = {
  dateLabel: "Today",
  verdict: "Fuel normally, keep the session easy",
  verdictDetail:
    "Your logged meals support a light training day, but recovery inputs are incomplete. Treat calorie burn as directional until wearable data is connected.",
  nextAction: "Log post-workout protein",
  sourceNote:
    "Meals and soreness are user-entered examples. Steps, active calories, and readiness are deterministic estimates for this early product slice. Rows marked Sample are illustrative; workouts you log appear beside them.",
};

const metrics = [
  { label: "Steps", value: "6,420", detail: "Estimated from baseline activity", source: "Estimated" },
  { label: "Active calories", value: "380", detail: "Projected from steps + planned ride", source: "Estimated" },
  { label: "Sleep", value: "7h 10m", detail: "User-entered last night", source: "User-entered" },
  { label: "Last meal", value: "2h ago", detail: "Greek yogurt, berries, granola", source: "User-entered" },
] as const;

type TimelineEntry = {
  id: string;
  time: string;
  minutes: number;
  title: string;
  detail: string;
  source: "Sample" | ActivitySourceLabel;
  origin?: ActivitySourceOrigin;
  status: "done" | "watch" | "next";
  href?: string;
};

const sampleTimeline: TimelineEntry[] = [
  { id: "sample-breakfast", time: "7:20 AM", minutes: 7 * 60 + 20, title: "Breakfast logged", detail: "Protein-forward meal, 31g protein.", source: "Sample", status: "done", href: "/app/log" },
  { id: "sample-walk", time: "10:45 AM", minutes: 10 * 60 + 45, title: "Walk detected", detail: "Estimated 1.8 mi easy effort.", source: "Sample", status: "done", href: "/app/fitness" },
  { id: "sample-lunch", time: "12:30 PM", minutes: 12 * 60 + 30, title: "Lunch gap", detail: "Carbs are light for an afternoon workout.", source: "Sample", status: "watch", href: "/app/log" },
  { id: "sample-planned", time: "5:30 PM", minutes: 17 * 60 + 30, title: "Planned workout", detail: "Zone 2 ride or strength primer.", source: "Sample", status: "next", href: "/app/workouts/zone-2-ride" },
];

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
      detail: `${workout.category} · ${workout.durationMin} min${calories > 0 ? ` · ${calories} active kcal` : ""}`,
      source: source.label,
      origin: source.origin,
      status: "done",
      href: "/app/fitness",
    };
  });
}

const decisions = [
  { label: "Keep intensity conversational", detail: "Add 35-50g carbs first if you want to push harder.", icon: Clock3 },
  { label: "Protect the protein window", detail: "Aim for 25-35g protein within two hours after training.", icon: UtensilsCrossed },
  { label: "Close the recovery loop", detail: "Add soreness and hydration tonight so tomorrow is less generic.", icon: ShieldCheck },
] as const;

const movementLoad = [
  { label: "Walking", value: 58, detail: "6.4k steps", color: toneStyles[toneFor("steps")].meter },
  { label: "Planned ride", value: 42, detail: "Zone 2", color: toneStyles[toneFor("workout")].meter },
  { label: "Strength strain", value: 18, detail: "Low", color: toneStyles[toneFor("workout")].meter },
];

const fuelWindows = [
  { label: "Breakfast", time: "7:20 AM", macro: "31g protein", state: "complete", fill: 64 },
  { label: "Lunch", time: "12:30 PM", macro: "Carbs light", state: "watch", fill: 38 },
  { label: "Post-workout", time: "Tonight", macro: "Protein due", state: "next", fill: 74 },
] as const;

const fuelStateVariant = {
  complete: "success",
  watch: "warning",
  next: "info",
} as const;

// Watch rows already happened but carry a gap, so they keep the open ring in
// the warning hue; Next rows are the upcoming open step (README 8.8).
const timelineNode = {
  done: { state: "done", className: undefined },
  watch: { state: "open", className: "border-lemon-500" },
  next: { state: "open", className: undefined },
} as const;

const originVariant = { logged: "success", manual: "info", estimated: "warning" } as const;

function SourceBadge({ children, origin }: { children: string; origin?: ActivitySourceOrigin }) {
  const variant = origin
    ? originVariant[origin]
    : children === "Estimated" ? "warning" : children === "Sample" ? "warning" : children === "Manual" ? "info" : "success";

  return (
    <Badge variant={variant} size="sm" className="whitespace-nowrap">
      {children}
    </Badge>
  );
}

const cardLinkClassName =
  "fw-press block rounded-card border border-hairline bg-surface p-4 shadow-e2 transition-colors hover:border-primary-200";

function TimelineEntryContent({ entry }: { entry: TimelineEntry }) {
  return (
    <>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <time className="text-xs font-semibold text-ink-muted">{entry.time}</time>
        <SourceBadge origin={entry.origin}>{entry.source}</SourceBadge>
      </div>
      <p className="mt-1.5 type-card-title text-ink">{entry.title}</p>
      <p className="mt-1 text-sm leading-normal text-ink-muted">{entry.detail}</p>
    </>
  );
}

function ActivityTimeline({ entries, nowStatus }: { entries: TimelineEntry[]; nowStatus?: string }) {
  const firstNext = entries.findIndex((entry) => entry.status === "next");
  return (
    <Timeline>
      {entries.map((entry, index) => {
        const node = timelineNode[entry.status];
        const asCard = entry.status !== "next";
        const content = <TimelineEntryContent entry={entry} />;
        return (
          <Fragment key={entry.id}>
            {index === firstNext && <TimelineNow status={nowStatus} />}
            <TimelineItem
              state={node.state}
              nodeClassName={cn(node.className, !asCard && "top-0.5")}
            >
              {asCard ? (
                entry.href ? (
                  <Link href={entry.href} className={cardLinkClassName}>
                    {content}
                  </Link>
                ) : (
                  <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2">{content}</div>
                )
              ) : entry.href ? (
                <Link href={entry.href} className="block rounded-inner pb-2 hover:bg-surface/60">
                  {content}
                </Link>
              ) : (
                <div className="pb-2">{content}</div>
              )}
            </TimelineItem>
          </Fragment>
        );
      })}
    </Timeline>
  );
}

const secondaryLinkClassName = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);

export default function ActivityPage() {
  const { workouts, persistence } = useWorkoutLog();
  const preview = usePreviewIdentity();
  const owner = useSessionOwner();
  const goalContext = useGoalContextStore();
  // Until the goal context has loaded, the store holds a placeholder summary.
  const signal = activitySignalNotice(goalContext.integrationSummary, goalContext.integrationLoaded);
  const signalNotice = signal ? (
    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-inner border border-hairline bg-surface px-3.5 py-3">
      <span className="text-sm font-bold text-ink">{signal.title}</span>
      <Badge variant="neutral" size="sm" dot>{signal.label}</Badge>
      <p className="w-full text-sm leading-normal text-ink-muted">{signal.detail}</p>
    </div>
  ) : null;
  const timeline = useMemo(
    () =>
      [...(preview ? sampleTimeline : []), ...loggedTimelineEntries((preview && persistence.mode === "preview") || (owner && persistence.mode === "authenticated" && persistence.userId === owner) ? workouts : [])].sort(
        (a, b) => a.minutes - b.minutes
      ),
    [workouts, preview, owner, persistence.mode, persistence.userId]
  );
  const loggedCount = workouts.length;

  if (!preview) {
    const ready = owner && owner === persistence.userId && persistence.mode === "authenticated";
    return (
      <div className="flex flex-col gap-4 px-4 pt-2 md:mx-auto md:max-w-[760px] md:gap-5 md:px-9 md:py-8">
        <header>
          <h1 className="type-display text-ink">Activity</h1>
          <p className="mt-1.5 text-sm leading-normal text-ink-muted">Today’s logged workouts and activities</p>
        </header>
        <section className="space-y-3">
          <h2 className="type-card-title text-[20px] text-ink">Today’s timeline</h2>
          {signalNotice}
          {persistence.status === "error" ? <p role="alert" className="rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-3 text-sm text-accent-700">Activity is unavailable. Refresh to try again.</p>
            : !ready ? <p role="status" className="text-sm text-ink-muted">Loading activity…</p>
            : timeline.length ? <ActivityTimeline entries={timeline} />
            : <p className="rounded-card border-[1.5px] border-dashed border-primary-200 p-[18px] text-center text-sm text-ink-muted">Your timeline will show the workouts and activities you log today.</p>}
          <Link className={secondaryLinkClassName} href="/app/fitness">Log an activity</Link>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:gap-6 md:px-9 md:py-8">
      <header className="min-w-0">
        <h1 className="type-display text-ink">Activity</h1>
        <p className="mt-1.5 text-sm leading-normal text-ink-muted">{activitySummary.dateLabel} · movement and fuel timing</p>
        <p className="mt-2 type-verdict text-primary-700">
          <span className="sr-only">Today&apos;s activity verdict: </span>
          {activitySummary.verdict}
        </p>
        <p className="mt-1 max-w-[680px] text-sm leading-normal text-ink-muted">{activitySummary.verdictDetail}</p>
      </header>

      <div className="grid min-w-0 gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <section aria-labelledby="activity-next-decisions" className="rounded-card border border-mint-line bg-mint-block p-4 md:p-[18px]">
            <h2 id="activity-next-decisions" className="type-eyebrow text-primary-700">Next decisions</h2>
            <p className="mt-2 type-statement text-ink">What changes the plan from here.</p>
            <ul className="mt-3 space-y-2">
              {decisions.map((decision) => (
                <DecisionRow key={decision.label} {...decision} />
              ))}
            </ul>
            <div className="mt-3 rounded-inner bg-surface px-3.5 py-3">
              <div className="mb-2 flex items-center justify-between gap-3 text-[13px] font-bold text-ink">
                <span>Current confidence</span>
                <span className="text-primary-700">Medium</span>
              </div>
              {/* Qualitative only. Confidence is a judgement here, not a
                  computed score, so the bar is decoration and is announced
                  as the word beside it, never as a figure. */}
              <div
                aria-hidden="true"
                className="h-[9px] overflow-hidden rounded-full bg-track"
              >
                <div className="h-full w-2/3 rounded-full bg-primary-500 transition-[width] duration-600 ease-out-soft" />
              </div>
              <p className="mt-2 text-xs leading-normal text-ink-muted">
                Add a wearable sync or recovery check-in to make this recommendation more precise.
              </p>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Link href="/app/log" className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md)}>
                {activitySummary.nextAction}
                <ArrowRight className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
              </Link>
              <Link href="/app/workouts" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md)}>
                Choose a workout for this verdict
                <Bike className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section aria-labelledby="activity-daily-log" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <h2 id="activity-daily-log" className="type-card-title text-[20px] text-ink">Daily activity log</h2>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">
                  <span>{timeline.length}</span>
                  <span>signal{timeline.length === 1 ? "" : "s"}</span>
                </Badge>
                <Link href="/app/fitness" className={secondaryLinkClassName}>
                  Open activity detail
                  <ArrowRight className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                </Link>
              </div>
            </div>
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-semibold text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-full bg-primary-700" />
                Done
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-full border-2 border-lemon-500 bg-surface" />
                Watch
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-full border-2 border-primary-500 bg-surface" />
                Next
              </span>
            </p>
            {signalNotice && <div className="mt-3">{signalNotice}</div>}
            <div className="mt-4">
              <ActivityTimeline
                entries={timeline}
                nowStatus={
                  loggedCount === 0
                    ? "No workouts logged today yet."
                    : `${loggedCount} logged workout${loggedCount === 1 ? "" : "s"} mixed in.`
                }
              />
            </div>
          </section>

          <Card className="space-y-4">
            <SectionHeader
              title="Movement load"
              description="Aisle-style scan of where today's effort comes from."
              action={<Badge variant="success" dot>Light day</Badge>}
            />
            {/* The bar lengths are relative weighting only — there is no
                measured capacity behind them, so they carry no axis, no
                readout, and no numeric announcement. The words carry the
                meaning; the bar is a visual rank. */}
            <div className="space-y-3.5">
              {movementLoad.map((load) => (
                <div key={load.label}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: load.color }}
                      />
                      <span className="min-w-0 truncate font-bold text-ink">{load.label}</span>
                    </span>
                    <span className="shrink-0 text-ink-muted">{load.detail}</span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-[9px] overflow-hidden rounded-full bg-track"
                  >
                    <div
                      className="h-full rounded-full transition-[width] duration-600 ease-out-soft"
                      style={{ width: `${load.value}%`, backgroundColor: load.color }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <div className="grid grid-cols-2 gap-2">
            {metrics.map((metric) => (
              <StatTile key={metric.label} label={metric.label} value={metric.value}>
                <p className="mt-1 text-xs leading-snug text-ink-muted">{metric.detail}</p>
                <div className="mt-2">
                  <SourceBadge>{metric.source}</SourceBadge>
                </div>
              </StatTile>
            ))}
          </div>

          <section aria-labelledby="activity-fuel-timing" className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
              <div className="min-w-0">
                <h2 id="activity-fuel-timing" className="type-card-title text-[20px] text-ink">Fuel timing</h2>
                <p className="mt-1 text-sm leading-normal text-ink-muted">When today&apos;s logged food supports your planned movement.</p>
              </div>
              <Badge variant="warning" dot>1 gap</Badge>
            </div>
            <ListCard>
              {fuelWindows.map((window) => (
                <div key={window.label} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold leading-snug text-ink">{window.label}</p>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">
                        {window.time} · {window.macro}
                      </p>
                    </div>
                    <Badge variant={fuelStateVariant[window.state]} size="sm" className="capitalize" dot>
                      {window.state}
                    </Badge>
                  </div>
                  {/* Same rule as movement load: no measured coverage exists
                      behind this width, so it stays a decorative rank. */}
                  <div
                    aria-hidden="true"
                    className="mt-2.5 h-[9px] overflow-hidden rounded-full bg-track"
                  >
                    <div
                      className="h-full rounded-full bg-primary-500 transition-[width] duration-600 ease-out-soft"
                      style={{ width: `${window.fill}%` }}
                    />
                  </div>
                </div>
              ))}
            </ListCard>
          </section>

          <Card className="space-y-2">
            <div className="flex items-center gap-2">
              <Info aria-hidden="true" className="size-5 shrink-0 text-lemon-700" strokeWidth={2} />
              <h2 className="type-card-title text-ink">Data honesty</h2>
            </div>
            <p className="text-sm leading-normal text-ink-muted">{activitySummary.sourceNote}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function DecisionRow({
  label,
  detail,
  icon: Icon,
}: {
  label: string;
  detail: string;
  icon: LucideIcon;
}) {
  return (
    <li className="flex gap-3 rounded-inner bg-surface px-3.5 py-3">
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink">{label}</p>
        <p className="mt-0.5 text-[13px] leading-normal text-neutral-600">{detail}</p>
      </div>
    </li>
  );
}
