"use client";

import Link from "next/link";
import {
  ArrowRight,
  Check,
  ChevronRight,
  Droplets,
  Dumbbell,
  HeartPulse,
  PlugZap,
  ShieldAlert,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListCard } from "@/components/ui/list-card";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { Ring } from "@/components/ui/ring";
import { SectionHeader } from "@/components/ui/section-header";
import { StatTile } from "@/components/ui/stat-tile";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";

const readiness = {
  score: 72,
  label: "Train, but cap intensity",
  detail:
    "Sleep and hydration look adequate. Soreness is still elevated, so FuelWell recommends strength technique work or Zone 2 instead of intervals.",
  nextAction: "Pick a lower-intensity workout",
};

const checklist = [
  { label: "Sleep entered", detail: "7h 10m, quality marked good", done: true, source: "User-entered", href: "/app/daily-review" },
  { label: "Hydration check", detail: "2 of 3 bottles logged", done: true, source: "User-entered", href: "/app/daily-review" },
  { label: "Soreness check", detail: "Legs marked 6/10 after yesterday", done: true, source: "User-entered", href: "/app/daily-review" },
  { label: "Wearable sync", detail: "Heart-rate variability is not connected yet", done: false, source: "Missing", href: "/app/settings" },
];

const recoverySignals = [
  { label: "Sleep", value: "7h 10m", status: "Good", source: "User-entered" },
  { label: "Hydration", value: "2/3", status: "Bottles — one more to go", source: "User-entered" },
  { label: "Soreness", value: "6/10", status: "High legs", source: "User-entered" },
  { label: "Inputs used", value: "3/4", status: "Wearable missing", source: "Estimated" },
] as const;

const nextActions = [
  { label: "Log a recovery snack", href: "/app/log", detail: "25g protein plus fruit keeps tomorrow's plan on track.", icon: UtensilsCrossed },
  { label: "Choose today's workout", href: "/app/workouts", detail: "Recommendations already account for soreness.", icon: Dumbbell },
  { label: "Review activity verdict", href: "/app/activity", detail: "See why the app is keeping intensity capped.", icon: HeartPulse },
] as const;

const readinessStack = [
  { label: "Sleep quality", value: 82, note: "Good", tone: toneFor("sleep"), connected: true },
  { label: "Hydration", value: 66, note: "One bottle short", tone: toneFor("hydration"), connected: true },
  { label: "Leg soreness", value: 58, note: "Cap intensity", tone: toneFor("soreness"), connected: true },
  { label: "Wearable signal", value: 0, note: "Not connected", tone: "neutral", connected: false },
] as const;

// Emphasis is authored per area alongside the entered value. Deriving it
// from a threshold would assert a decision rule this app does not implement.
// Every meter is the soreness tone; only the authored area is tinted.
const bodyAreas = [
  { label: "Upper", value: 2, plate: "bg-page text-ink" },
  { label: "Core", value: 3, plate: "bg-page text-ink" },
  { label: "Legs", value: 6, plate: "bg-rose-50 text-rose-700" },
  { label: "Joints", value: 1, plate: "bg-page text-ink" },
] as const;

const sorenessMeter = toneStyles[toneFor("soreness")].meter;

function SourceBadge({ children }: { children: string }) {
  const variant =
    children === "Missing" ? "neutral" : children === "Estimated" ? "warning" : "success";

  return (
    <Badge variant={variant} size="sm" className="whitespace-nowrap">
      {children}
    </Badge>
  );
}

const pillLinkClassName = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);

export default function RecoveryPage() {
  const readyCount = checklist.filter((item) => item.done).length;

  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:gap-6 md:px-9 md:py-8">
      <header className="min-w-0">
        <h1 className="type-display text-ink">Recovery</h1>
        <p className="mt-1.5 text-sm leading-normal text-ink-muted">Sleep, soreness, hydration, and readiness signals</p>
        <p className="mt-2 type-verdict text-primary-700">{readiness.label}</p>
        <p className="mt-1 max-w-[680px] text-sm leading-normal text-ink-muted">{readiness.detail}</p>
      </header>

      <div className="grid min-w-0 grid-cols-1 gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <section aria-labelledby="recovery-next-actions" className="rounded-card border border-mint-line bg-mint-block p-4 md:p-[18px]">
            <h2 id="recovery-next-actions" className="type-eyebrow text-primary-700">Next actions</h2>
            <p className="mt-2 type-statement text-ink">Turn recovery data into tonight&apos;s plan.</p>
            <p className="mt-1.5 text-sm leading-normal text-neutral-600">
              Clear next action: log protein plus fluids before bed so tomorrow&apos;s readiness estimate has one less guess.
            </p>
            <div className="mt-3 space-y-2">
              {nextActions.map((action) => (
                <ActionLink key={action.label} {...action} />
              ))}
            </div>
            <div className="mt-3 rounded-inner bg-surface px-3.5 py-3">
              <div className="mb-2 flex items-center justify-between gap-3 text-[13px] font-bold text-ink">
                <span>Tonight target</span>
                <span className="text-primary-700">2 tasks</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link href="/app/daily-review" className={pillLinkClassName}>
                  <Droplets className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                  <span>+1 bottle</span>
                </Link>
                <Link href="/app/log" className={pillLinkClassName}>
                  <UtensilsCrossed className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                  <span>25g protein</span>
                </Link>
              </div>
            </div>
            <Link
              href="/app/workouts"
              className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "mt-4 w-full")}
            >
              {readiness.nextAction}
              <ArrowRight className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
            </Link>
          </section>
          <Card className="space-y-4">
            <SectionHeader
              eyebrow="Readiness estimate"
              title="Readiness makeup"
              description="The ingredients behind today's cap-intensity call."
              action={<Badge variant="warning" dot>mixed</Badge>}
            />
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
              <Ring
                value={readiness.score}
                target={100}
                label={`Readiness estimate: ${readiness.score} out of 100`}
                color={toneStyles[toneFor("readiness")].meter}
                className="md:size-33"
              >
                <span className="type-hero-figure text-ink">{readiness.score}</span>
                <span className="mt-0.5 text-[11px] font-semibold text-ink-muted">of 100</span>
              </Ring>
              {/* Nothing in the app composes these inputs into the readiness
                  score, so the bars stay unscaled: no axis, no numeric readout,
                  no numeric announcement. The note is the meaning. */}
              <div className="w-full min-w-0 flex-1 space-y-3">
                {readinessStack.map((item) => (
                  <div key={item.label}>
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-[13px]">
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={cn("size-2.5 shrink-0 rounded-full", toneStyles[item.tone].dot)}
                        />
                        <span className="min-w-0 truncate font-bold text-ink">{item.label}</span>
                      </span>
                      <span className="shrink-0 text-ink-muted">{item.note}</span>
                    </div>
                    {item.connected ? (
                      <div
                        aria-hidden="true"
                        className="h-[9px] overflow-hidden rounded-full bg-track"
                      >
                        <div
                          className="h-full rounded-full transition-[width] duration-600 ease-out-soft"
                          style={{ width: `${item.value}%`, backgroundColor: toneStyles[item.tone].meter }}
                        />
                      </div>
                    ) : (
                      // No series, no bar. A zero-width fill would read as "you
                      // scored zero" rather than "this input is missing".
                      <div className="flex min-h-[18px] items-center gap-2 rounded-full border border-dashed border-hairline-strong px-3">
                        <PlugZap className="size-3 shrink-0 text-ink-muted" strokeWidth={2.5} aria-hidden="true" />
                        <span className="truncate text-xs font-semibold text-ink-muted">
                          No data yet
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </Card>

          <section aria-labelledby="recovery-checklist" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <h2 id="recovery-checklist" className="type-card-title text-[20px] text-ink">Recovery checklist</h2>
              <Badge variant={readyCount === checklist.length ? "success" : "neutral"}>
                <span>
                  {readyCount} of {checklist.length}
                </span>
                <span>ready</span>
              </Badge>
            </div>
            <ListCard className="mt-3">
              {checklist.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="group flex min-h-14 w-full min-w-0 items-start gap-3 px-3.5 py-3 transition-colors hover:bg-page"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-check",
                      item.done
                        ? "bg-primary-700 text-white"
                        : "bg-surface ring-[1.5px] ring-inset ring-ink-subtle"
                    )}
                  >
                    {item.done && <Check className="size-[13px]" strokeWidth={3} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <p
                        className={cn(
                          "min-w-0 text-[15px] font-semibold leading-snug",
                          item.done ? "text-ink-subtle line-through" : "text-ink"
                        )}
                      >
                        {item.label}
                      </p>
                      <SourceBadge>{item.source}</SourceBadge>
                    </div>
                    <p className="mt-0.5 text-xs leading-normal text-ink-muted">{item.detail}</p>
                  </div>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-4 shrink-0 self-center text-primary-700"
                    strokeWidth={2.25}
                  />
                </Link>
              ))}
            </ListCard>
          </section>

          <Card className="space-y-4">
            <SectionHeader
              title="Soreness map"
              description="Body-area detail for the workout recommendation."
              action={<Badge variant="error" dot>legs high</Badge>}
            />
            <div className="grid grid-cols-2 gap-2">
              {bodyAreas.map((area) => (
                <div
                  key={area.label}
                  className={cn("min-w-0 rounded-inner px-3 py-3.5", area.plate)}
                >
                  <p className="min-w-0 truncate text-xs font-semibold">{area.label}</p>
                  <p className="mt-1 type-figure">
                    {area.value}
                    <span className="font-sans text-xs font-normal text-ink-muted">/10</span>
                  </p>
                  {/* The 0-10 scale is the one the user actually enters against,
                      so the bar is measured and its endpoints are labelled. */}
                  <div className="mt-2.5">
                    <ProgressMeter
                      value={area.value}
                      target={10}
                      color={sorenessMeter}
                      size="sm"
                      label={`${area.label} soreness: ${area.value} out of 10`}
                    />
                  </div>
                  <p className="mt-1 flex items-center justify-between text-xs text-ink-muted">
                    <span>0</span>
                    <span>10</span>
                  </p>
                </div>
              ))}
            </div>
            <p className="text-xs leading-normal text-ink-muted">
              Scale runs 0 (no soreness) to 10 (very sore).
            </p>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:gap-6">

          <div className="grid grid-cols-2 gap-2">
            {recoverySignals.map((signal) => (
              <StatTile key={signal.label} label={signal.label} value={signal.value}>
                <p className="mt-1 text-xs leading-snug text-ink-muted">{signal.status}</p>
                <div className="mt-2">
                  <SourceBadge>{signal.source}</SourceBadge>
                </div>
              </StatTile>
            ))}
          </div>

          <Card className="space-y-2">
            <div className="flex items-center gap-2">
              <ShieldAlert aria-hidden="true" className="size-5 shrink-0 text-lemon-700" strokeWidth={2} />
              <h2 className="type-card-title text-ink">What is estimated?</h2>
            </div>
            <p className="text-sm leading-normal text-ink-muted">
              Today&apos;s readiness is calculated from your logged sleep, hydration, and soreness — the signals shown above are today&apos;s only. HRV, resting heart rate, and workout load are not included yet.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ActionLink({
  label,
  href,
  detail,
  icon: Icon,
}: {
  label: string;
  href: string;
  detail: string;
  icon: LucideIcon;
}) {
  return (
    <Link
      href={href}
      className="fw-press group flex min-h-11 items-start gap-3 rounded-inner bg-surface px-3.5 py-3 ring-1 ring-inset ring-hairline-strong transition-colors hover:ring-primary-200"
    >
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-ink">{label}</p>
        <p className="mt-0.5 text-[13px] leading-normal text-neutral-600">{detail}</p>
      </div>
      <ChevronRight
        aria-hidden="true"
        className="size-4 shrink-0 self-center text-primary-700"
        strokeWidth={2.25}
      />
    </Link>
  );
}
