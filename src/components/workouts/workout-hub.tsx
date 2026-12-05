"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Check,
  HeartPulse,
  Home,
  Info,
  MessageSquare,
  Play,
  Plus,
  Scale,
  Sparkles,
  Timer,
  X,
  type LucideIcon,
} from "lucide-react";
import { MediaCard } from "@/components/patterns/media-card";
import { Popover } from "@/components/patterns/popover";
import { Tag } from "@/components/ui/badge";
import {
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { MintBlock } from "@/components/ui/mint-block";
import { cn } from "@/lib/utils/cn";
import type { WeekDay } from "@/lib/workout-history";
import {
  FAMILY_LABEL,
  WORKOUT_COUNT,
  WORKOUT_FAMILIES,
  workoutHref,
  type WorkoutFamily,
  type WorkoutLibraryItem,
} from "@/lib/workout-library";
import { QUICK_PICKS } from "@/lib/workout-filters";
import { FamilyPlate, WorkoutPlate, liveWorkoutHref } from "./workout-cards";

const CUSTOMIZE_HREF =
  "/app/coach?prompt=Help%20me%20customize%20today%27s%20workout%20recommendation.";

const whiteTag = "bg-surface text-ink";

export function WeekStrip({
  days,
  sample,
  onToday,
}: {
  days: readonly WeekDay[];
  sample: boolean;
  onToday?: () => void;
}) {
  return (
    <section
      aria-labelledby="week-strip-heading"
      className="rounded-card border border-hairline bg-surface px-4 py-3.5 shadow-e2"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="week-strip-heading" className="text-[15px] font-bold text-ink">
          This week
        </h2>
        {sample && (
          <span className="inline-flex h-7 items-center rounded-full px-3 text-xs font-bold text-ink ring-1 ring-inset ring-hairline-strong">
            Sample
          </span>
        )}
      </div>
      <ol className="mt-3 grid grid-cols-7 gap-1">
        {days.map((day) => {
          const label = `${day.label}${day.isToday ? ", today" : ""}: ${day.done ? `${day.minutes} min` : day.isFuture ? "ahead" : "no workout"}`;
          const circle = cn(
            "flex size-9 items-center justify-center rounded-full min-[360px]:size-10",
            day.done
              ? "bg-teal-500 text-white"
              : day.isToday
                ? "bg-surface text-primary-700 ring-2 ring-inset ring-primary-700"
                : "bg-track",
          );
          return (
            <li
              key={day.date}
              className="flex min-w-0 flex-col items-center gap-1.5"
              aria-label={label}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "text-xs font-semibold",
                  day.isToday ? "text-primary-700" : "text-ink-muted",
                )}
              >
                {day.label}
              </span>
              {day.isToday && !day.done && onToday ? (
                <button
                  type="button"
                  onClick={onToday}
                  aria-label="Log today's activity"
                  className={cn(
                    circle,
                    "fw-press relative after:absolute after:-inset-1 after:content-['']",
                  )}
                >
                  <Plus
                    aria-hidden="true"
                    className="size-5"
                    strokeWidth={2.2}
                  />
                </button>
              ) : (
                <span aria-hidden="true" className={circle}>
                  {day.done && <Check className="size-5" strokeWidth={2.6} />}
                  {day.isToday && !day.done && (
                    <Plus className="size-5" strokeWidth={2.2} />
                  )}
                </span>
              )}
              <span
                aria-hidden="true"
                className={cn(
                  "h-4 text-xs",
                  day.isToday
                    ? "font-semibold text-primary-700"
                    : "text-ink-muted",
                )}
              >
                {day.done ? `${day.minutes}m` : day.isToday ? "Today" : ""}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export interface PickReason {
  label: string;
  icon: LucideIcon;
}

export interface CoachInput {
  label: string;
  used: boolean;
}

/** Coach pick (MOV-05) with why-chips and the inputs popover (MOV-06). */
export function CoachPickCard({
  pick,
  reason,
  inputs,
}: {
  pick: WorkoutLibraryItem;
  reason: PickReason;
  inputs: readonly CoachInput[];
}) {
  const [inputsOpen, setInputsOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const ReasonIcon = reason.icon;
  const chip =
    "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold";
  return (
    <MintBlock
      as="section"
      className="min-w-0"
      data-testid="workout-recommendation"
      aria-labelledby="coach-pick-heading"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="coach-pick-heading" className="type-eyebrow text-primary-700">
          Coach recommends
        </h2>
        <span
          className={cn(
            "inline-flex h-7 items-center rounded-full px-3 text-xs font-bold",
            whiteTag,
          )}
        >
          Start here
        </span>
      </div>
      <div className="mt-3 md:grid md:grid-cols-2 md:items-start md:gap-5">
        <div className="relative aspect-[16/10] w-full overflow-hidden rounded-inner">
          <WorkoutPlate workout={pick} />
          <span
            className={cn(
              "absolute top-2.5 left-2.5 inline-flex h-7 items-center rounded-full px-3 text-xs font-bold",
              whiteTag,
            )}
          >
            {pick.duration}
          </span>
        </div>
        <div className="min-w-0">
          <h3 className="mt-3 md:mt-0 type-statement text-[22px] text-ink">
            {pick.title}
          </h3>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Tag variant="neutral" className={whiteTag}>
              {pick.intensity}
            </Tag>
            <Tag variant="neutral" className={cn(whiteTag, "max-w-full")}>
              <span className="truncate">{pick.equipment}</span>
            </Tag>
          </div>
          <p className="mt-3 text-[13px] font-semibold text-ink-muted">
            Why this pick
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            <span className={cn(chip, "bg-surface text-ink")}>
              <ReasonIcon
                aria-hidden="true"
                className="size-4"
                strokeWidth={2.2}
              />
              {reason.label}
            </span>
            <span className={cn(chip, "bg-violet-50 text-violet-700")}>
              <HeartPulse
                aria-hidden="true"
                className="size-4"
                strokeWidth={2.2}
              />
              {pick.recoveryCost} recovery cost
            </span>
            <button
              ref={anchor}
              type="button"
              aria-haspopup="dialog"
              aria-expanded={inputsOpen}
              onClick={() => setInputsOpen((open) => !open)}
              className={cn(
                chip,
                "fw-press relative after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
                inputsOpen
                  ? "bg-primary-950 text-white"
                  : "bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              )}
            >
              <Info aria-hidden="true" className="size-4" strokeWidth={2.2} />
              What it uses
            </button>
          </div>
          <Popover
            open={inputsOpen}
            onOpenChange={setInputsOpen}
            anchor={anchor}
            title="Built from what you logged"
          >
            <ul className="flex flex-wrap gap-2">
              {inputs.map((input) => (
                <li
                  key={input.label}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-bold ring-1 ring-inset ring-hairline-strong",
                    input.used ? "text-ink" : "text-ink-muted",
                  )}
                >
                  {input.used ? (
                    <Check
                      aria-hidden="true"
                      className="size-3.5"
                      strokeWidth={2.6}
                    />
                  ) : (
                    <X
                      aria-hidden="true"
                      className="size-3.5"
                      strokeWidth={2.6}
                    />
                  )}
                  <span className="sr-only">
                    {input.used ? "Uses " : "Not yet: "}
                  </span>
                  {input.label}
                </li>
              ))}
            </ul>
          </Popover>
          <div className="mt-4 flex items-center gap-2">
            <Link
              href={liveWorkoutHref(pick.id)}
              className={cn(
                buttonBaseStyles,
                buttonVariantStyles.primary,
                buttonSizeStyles.lg,
                "min-w-0 flex-[1.4]",
              )}
            >
              <Play
                aria-hidden="true"
                className="size-4 shrink-0"
                strokeWidth={2.4}
              />
              Start
            </Link>
            <Link
              href={workoutHref(pick.id)}
              aria-label={`Preview ${pick.title}`}
              className={cn(
                buttonBaseStyles,
                buttonVariantStyles.secondary,
                buttonSizeStyles.lg,
                "min-w-0 flex-1",
              )}
            >
              Preview
            </Link>
            <Link
              href={CUSTOMIZE_HREF}
              aria-label="Customize with Coach"
              className={cn(
                buttonBaseStyles,
                buttonVariantStyles.secondary,
                buttonSizeStyles.icon,
              )}
            >
              <MessageSquare
                aria-hidden="true"
                className="size-[18px]"
                strokeWidth={2.2}
              />
            </Link>
          </div>
        </div>
      </div>
    </MintBlock>
  );
}

export function OtherOptions({
  options,
}: {
  options: readonly WorkoutLibraryItem[];
}) {
  const rail = useRef<HTMLUListElement>(null);
  const [pager, setPager] = useState({ pages: 1, page: 0 });
  const measure = () => {
    const el = rail.current;
    const first = el?.firstElementChild as HTMLElement | null;
    if (!el || !first) return;
    const step = first.offsetWidth + Number.parseFloat(getComputedStyle(el).columnGap || "0");
    const pages = Math.max(1, Math.round((el.scrollWidth - el.clientWidth) / step) + 1);
    const page = Math.min(pages - 1, Math.round(el.scrollLeft / step));
    setPager((current) => (current.pages === pages && current.page === page ? current : { pages, page }));
  };
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [options.length]);
  if (options.length === 0) return null;
  return (
    <section aria-labelledby="other-options-heading" className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2
          id="other-options-heading"
          className="type-card-title text-[21px] text-ink"
        >
          Other options
        </h2>
        <span className="type-meta text-ink-muted md:hidden">
          Swipe for {options.length}
        </span>
      </div>
      <ul
        ref={rail}
        onScroll={measure}
        className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0 [&::-webkit-scrollbar]:hidden">
        {options.map((option) => (
          <li
            key={option.id}
            className="w-[46%] min-w-[150px] shrink-0 snap-start md:w-auto md:min-w-0"
          >
            <MediaCard
              className="h-full"
              href={workoutHref(option.id)}
              plate={<WorkoutPlate workout={option} />}
              title={option.title}
              meta={`${option.duration} · ${option.intensity}`}
            />
          </li>
        ))}
      </ul>
      {pager.pages > 1 && (
        <div aria-hidden="true" className="mt-2.5 flex justify-center gap-1.5 md:hidden">
          {Array.from({ length: pager.pages }, (_, index) => (
            <span
              key={index}
              className={cn("size-1.5 rounded-full", index === pager.page ? "bg-primary-700" : "bg-mint-line")}
            />
          ))}
        </div>
      )}
    </section>
  );
}

const BROWSE_ORDER: WorkoutFamily[] = WORKOUT_FAMILIES;

export function BrowseByMovement({
  counts,
  onFamily,
  onLibrary,
}: {
  counts: Record<WorkoutFamily, number>;
  onFamily: (family: WorkoutFamily) => void;
  onLibrary: () => void;
}) {
  return (
    <section aria-labelledby="browse-heading" className="min-w-0">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2
          id="browse-heading"
          className="type-card-title text-[21px] text-ink"
        >
          Browse by movement
        </h2>
        <button
          type="button"
          onClick={onLibrary}
          aria-label={`Open the workout library, ${WORKOUT_COUNT} workouts`}
          className="fw-press -mr-2 inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
        >
          Library · {WORKOUT_COUNT}
        </button>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 min-[380px]:grid-cols-3 md:gap-3">
        {BROWSE_ORDER.map((family) => (
          <li key={family} className="min-w-0">
            <button
              type="button"
              onClick={() => onFamily(family)}
              aria-label={`${FAMILY_LABEL[family]}, ${counts[family]} workouts`}
              className="fw-press flex w-full min-w-0 flex-col overflow-hidden rounded-card border border-hairline bg-surface text-left shadow-e2 transition-colors hover:border-primary-200"
            >
              <span className="relative block aspect-[16/10] w-full overflow-hidden bg-mint-block">
                <FamilyPlate family={family} />
              </span>
              <span className="flex min-w-0 items-baseline justify-between gap-1 px-2.5 py-2">
                <span className="truncate text-[13px] font-bold text-ink">
                  {FAMILY_LABEL[family]}
                </span>
                <span className="shrink-0 text-xs font-semibold text-ink-muted">
                  {counts[family]}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

const QUICK_ICON: Record<string, { icon: LucideIcon; tone: string }> = {
  "under-20": { icon: Timer, tone: "text-primary-700" },
  "minimal-equipment": { icon: Home, tone: "text-primary-700" },
  "low-recovery": { icon: HeartPulse, tone: "text-violet-700" },
  coach: { icon: Sparkles, tone: "text-primary-700" },
};

/** MOV-08: four tiles with real counts; a tap opens the library filtered. */
export function QuickPicks({
  counts,
  onPick,
}: {
  counts: Record<(typeof QUICK_PICKS)[number]["id"], number>;
  onPick: (id: (typeof QUICK_PICKS)[number]["id"]) => void;
}) {
  return (
    <section aria-labelledby="quick-picks-heading" className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="quick-picks-heading" className="type-eyebrow text-primary-700">
          Quick picks
        </h2>
        <span className="type-meta text-ink-muted">
          One tap filters the library
        </span>
      </div>
      <ul className="grid grid-cols-2 gap-2.5">
        {QUICK_PICKS.map((pick) => {
          const { icon: Icon, tone } = QUICK_ICON[pick.id];
          return (
            <li key={pick.id} className="min-w-0">
              <button
                type="button"
                disabled={counts[pick.id] === 0}
                onClick={() => onPick(pick.id)}
                className="fw-press flex h-full w-full min-w-0 flex-col items-start gap-2.5 rounded-card border border-hairline bg-surface p-3.5 text-left transition-colors hover:border-primary-200 disabled:cursor-not-allowed disabled:bg-page disabled:hover:border-hairline"
              >
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-full ring-1 ring-inset ring-hairline-strong",
                    tone,
                  )}
                >
                  <Icon aria-hidden="true" className="size-5" strokeWidth={2} />
                </span>
                <span className="text-[15px] font-bold leading-tight text-ink">
                  {pick.label}
                </span>
                <span className="type-meta text-ink-muted">
                  {counts[pick.id]} workouts
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export const REASON_ICONS = { balanced: Scale } as const;
