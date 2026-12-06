"use client";

import { useState } from "react";
import Link from "next/link";
import { Activity, ArrowRight, Check, ChevronRight, Droplets, Moon, Plus, UtensilsCrossed, Watch } from "lucide-react";
import { BodyMap, type MuscleGroup } from "@/components/patterns/body-map";
import { Stepper } from "@/components/patterns/stepper";
import { Tag } from "@/components/ui/badge";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Ring } from "@/components/ui/ring";
import { Sheet } from "@/components/ui/sheet";
import { useUndoToast } from "@/components/ui/toast";
import {
  AREA_GROUPS,
  AREA_LABEL,
  BOTTLE_ML,
  BOTTLE_TARGET,
  SLEEP_QUALITY_LABEL,
  SORENESS_AREAS,
  SORENESS_LEVELS,
  formatSleep,
  type SleepQuality,
  type SorenessArea,
} from "@/lib/recovery";
import { useBodyLog } from "@/lib/use-body-log";
import { restoreRecoveryEntry, saveRecoveryEntry } from "@/lib/use-recovery-log";
import { cn } from "@/lib/utils/cn";
import { useReadiness } from "./use-readiness";
import { SampleTag } from "@/components/patterns/sample-tag";

type Panel = "sleep" | "soreness" | null;

const secondarySm = cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm);

function Tick({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full",
        done ? "bg-primary-700 text-white" : "border-2 border-hairline-strong",
      )}
    >
      {done && <Check className="size-4" strokeWidth={3} />}
    </span>
  );
}

/** Joint soreness has no muscle region, so it is drawn as dots on the front figure's joints (236 x 120 viewBox at md). */
const JOINTS = [
  [33, 50], [87, 50], [24, 92], [96, 92], [47, 120], [73, 120], [48, 172], [72, 172],
] as const;

function JointDots({ value }: { value: number }) {
  const opacity = 0.35 + Math.min(1, value / 10) * 0.65;
  return (
    <svg aria-hidden="true" viewBox="0 0 120 236" width={120} height={236} className="pointer-events-none absolute inset-0 m-auto">
      {JOINTS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={4.5} className="fill-surface stroke-rose-700" strokeWidth={2} style={{ opacity }} />
      ))}
    </svg>
  );
}

function SleepArt() {
  return (
    <svg aria-hidden="true" viewBox="0 0 160 96" className="h-24 w-full rounded-inner bg-violet-50">
      <circle cx={100} cy={40} r={30} className="fill-violet-100" />
      <rect x={22} y={72} width={120} height={6} rx={3} className="fill-violet-100" />
      <path d="M44 70 L62 46 L80 68 L118 68" fill="none" strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" className="stroke-violet-700" />
      <circle cx={128} cy={62} r={8} className="fill-violet-700" />
    </svg>
  );
}

function BottleArt({ filled }: { filled: number }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 160 96" className="h-24 w-full rounded-inner bg-sky-50">
      <circle cx={80} cy={58} r={34} className="fill-sky-100" />
      {Array.from({ length: BOTTLE_TARGET }, (_, index) => {
        const x = 47 + index * 26;
        const full = index < filled;
        return (
          <g key={index}>
            <rect x={x + 5} y={22} width={12} height={8} rx={2} className={full ? "fill-sky-700" : "fill-none stroke-sky-500"} strokeWidth={2} strokeDasharray={full ? undefined : "3 3"} />
            <rect x={x} y={30} width={22} height={52} rx={7} className={full ? "fill-sky-500" : "fill-surface stroke-sky-500"} strokeWidth={2} strokeDasharray={full ? undefined : "4 4"} />
            {full && <rect x={x + 5} y={38} width={4} height={34} rx={2} className="fill-white/40" />}
          </g>
        );
      })}
    </svg>
  );
}

function ReasonRow({
  icon: Icon,
  tint,
  label,
  note,
  value,
  onAdd,
  dashed,
}: {
  icon: typeof Moon;
  tint: string;
  label: string;
  note?: string;
  value?: string;
  onAdd?: () => void;
  dashed?: boolean;
}) {
  return (
    <li
      className={cn(
        "flex min-h-14 items-center gap-2.5 rounded-inner px-3 py-2.5 md:gap-3 md:px-3.5",
        dashed ? "border-[1.5px] border-dashed border-mint-line" : "bg-surface",
      )}
    >
      <span aria-hidden="true" className={cn("flex size-9 shrink-0 items-center justify-center rounded-full", tint)}>
        <Icon className="size-[18px]" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1 text-[16px] font-semibold leading-tight text-ink min-[360px]:min-w-max min-[360px]:whitespace-nowrap">{label}</span>
      {note && <span className="ml-auto min-w-0 max-w-[5.5rem] text-right text-[12px] leading-tight text-ink-muted md:max-w-[7.5rem] md:text-[13px]">{note}</span>}
      {value ? (
        <span className="whitespace-nowrap font-heading text-[22px] leading-none text-ink">{value}</span>
      ) : onAdd ? (
        <Button variant="secondary" size="sm" onClick={onAdd} aria-label={`Add ${label.toLowerCase()}`}>
          Add
        </Button>
      ) : null}
    </li>
  );
}

export function RecoveryView() {
  const { inputs, readiness, sample, sorenessFrom, sleepFrom, scope, day, waterMl, today, connected, wearableLabel, basisLine } = useReadiness();
  const { addBodyLogEntry } = useBodyLog();
  const { showUndo, undoToast } = useUndoToast();
  const [panel, setPanel] = useState<Panel>(null);
  const [why, setWhy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sorest = readiness?.sorest ?? null;
  const bottles = inputs.bottles;
  const soreness = inputs.soreness ?? {};
  const hasSoreness = Object.keys(soreness).length > 0;
  const holds = (id: "sleep" | "hydration" | "soreness") => readiness?.reasons.find((reason) => reason.id === id)?.holdsBack ?? false;
  const capped = readiness ? readiness.score < 80 : false;
  const sourceWord = sample ? "Sample" : "User-entered";

  const addBottle = async () => {
    if (!scope) return;
    setError(null);
    const base = waterMl ?? (bottles ?? 0) * BOTTLE_ML;
    const result = await addBodyLogEntry({ date: day, waterMl: base + BOTTLE_ML });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    showUndo("1 bottle added", () => {
      void addBodyLogEntry({ date: day, waterMl: base }).then((undone) => !undone.ok && setError(undone.error));
    });
  };

  const highlight: Partial<Record<MuscleGroup, number>> = {};
  for (const [area, groups] of Object.entries(AREA_GROUPS) as [Exclude<SorenessArea, "joints">, string[]][]) {
    const value = soreness[area];
    if (value === undefined) continue;
    for (const group of groups) highlight[group as MuscleGroup] = Math.min(1, value / 10);
  }

  const readinessBlock = (
    <section aria-labelledby="readiness-title" className="rounded-card border border-mint-line bg-mint-block p-3 min-[360px]:p-4 md:p-5">
      <h2 id="readiness-title" className="sr-only">
        Readiness
      </h2>
      <div className="flex items-center gap-4">
        <Ring
          value={readiness?.score ?? 0}
          target={100}
          label={readiness ? `Readiness estimate ${readiness.score} of 100` : "Readiness not known yet"}
          color="var(--color-violet-500)"
          className="size-32 max-[359px]:size-24"
        >
          <span className="font-heading text-[34px] leading-none text-ink">{readiness ? readiness.score : "–"}</span>
          <span className="mt-1 text-[12px] font-semibold text-ink-muted">readiness</span>
          {readiness && <span className="text-[11px] text-ink-muted">estimate</span>}
        </Ring>
        <p className="min-w-0 flex-1 font-heading text-[20px] leading-snug text-ink md:text-[22px]">
          {readiness ? readiness.statement : "Check in below to see how ready you are today."}
        </p>
      </div>
      {basisLine && <p className="mt-3 text-[13px] text-ink-muted">{basisLine}</p>}
      <ul className="mt-4 flex flex-col gap-2">
        <ReasonRow
          icon={Moon}
          tint="bg-violet-50 text-violet-700"
          label="Sleep"
          note={inputs.sleepQuality ? SLEEP_QUALITY_LABEL[inputs.sleepQuality] : sleepFrom === "wearable" ? "From watch" : undefined}
          value={inputs.sleepMinutes !== undefined ? formatSleep(inputs.sleepMinutes) : undefined}
          onAdd={() => setPanel("sleep")}
        />
        <ReasonRow
          icon={Droplets}
          tint="bg-sky-50 text-sky-700"
          label="Hydration"
          note={bottles !== undefined ? (bottles >= BOTTLE_TARGET ? "Done" : `${BOTTLE_TARGET - bottles} to go`) : undefined}
          value={bottles !== undefined ? `${bottles} of ${BOTTLE_TARGET}` : undefined}
          onAdd={() => void addBottle()}
        />
        <ReasonRow
          icon={Activity}
          tint="bg-rose-50 text-rose-700"
          label={sorest ? `${AREA_LABEL[sorest.area].replace(/s$/, "")} soreness` : "Soreness"}
          note={sorest ? (holds("soreness") ? "Holding you back" : sorenessFrom === "yesterday" ? "From yesterday" : undefined) : undefined}
          value={sorest ? `${sorest.value}/10` : undefined}
          onAdd={() => setPanel("soreness")}
        />
        <ReasonRow icon={Watch} tint="bg-surface text-ink-muted" label="Wearable" note={connected ? `${wearableLabel}, connected` : "Not connected"} dashed />
      </ul>
      <Link href="/app/workouts" className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.lg, "mt-4 min-h-12 w-full")}>
        {capped ? "Pick a lower-intensity workout" : "Pick a workout"}
        <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
      </Link>
    </section>
  );

  const sorenessCard = (
    <section aria-labelledby="soreness-title" className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="soreness-title" className="font-heading text-[22px] text-ink">
          Soreness
        </h2>
        <Button variant="secondary" size="sm" onClick={() => setPanel("soreness")}>
          {hasSoreness ? "Update" : "Add"}
        </Button>
      </div>
      <div className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <div className="relative">
          <BodyMap tone="rose" sides="front" size="md" captions={false} highlight={highlight} label="Soreness map" />
          {(soreness.joints ?? 0) > 0 && <JointDots value={soreness.joints ?? 0} />}
        </div>
        <div>
          {hasSoreness ? (
            <dl className="flex flex-col gap-2.5">
              {SORENESS_AREAS.map((area) => (
                <div key={area} className="flex items-baseline justify-between gap-3">
                  <dt className="text-[16px] font-semibold text-ink">{AREA_LABEL[area]}</dt>
                  <dd className="font-heading text-[22px] leading-none text-ink">
                    <span className={cn((soreness[area] ?? 0) >= 5 && "text-rose-700")}>{soreness[area] ?? 0}</span>
                    <span className="font-sans text-[12px] text-ink-muted">/10</span>
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-[14px] text-ink-muted">No soreness entered today. Finish a workout or tap Add.</p>
          )}
          {hasSoreness && (
            <p className="mt-3 text-[13px] text-ink-muted">
              Darker means more sore.{(soreness.joints ?? 0) > 0 && <> Joint dots show {soreness.joints}/10.</>}
            </p>
          )}
        </div>
      </div>
      {hasSoreness && (
        <Tag variant="neutral" className="mt-3 ring-1 ring-inset ring-hairline">
          {sorenessFrom === "yesterday" ? `${sourceWord} · from yesterday` : sourceWord}
        </Tag>
      )}
    </section>
  );

  const sleepCard = (
    <section aria-labelledby="sleep-title" className="flex flex-col rounded-card border border-hairline bg-surface p-3 shadow-e2">
      <button type="button" onClick={() => setPanel("sleep")} className="fw-press text-left" aria-label="Edit sleep">
        <SleepArt />
      </button>
      <h2 id="sleep-title" className="mt-2.5 font-sans text-[13px] text-ink-muted">
        Sleep
      </h2>
      <p className="font-heading text-[26px] leading-tight text-ink">{inputs.sleepMinutes !== undefined ? formatSleep(inputs.sleepMinutes) : "–"}</p>
      {inputs.sleepMinutes !== undefined ? (
        <Tag variant="recovery" className="mt-1.5 self-start">
          {inputs.sleepQuality ? `${SLEEP_QUALITY_LABEL[inputs.sleepQuality]} · ` : ""}
          {sleepFrom === "wearable" ? `from ${wearableLabel}` : sleepFrom === "sample" ? "sample" : "user-entered"}
        </Tag>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => setPanel("sleep")} className="mt-1.5 self-start">
          Add sleep
        </Button>
      )}
    </section>
  );

  const waterCard = (
    <section aria-labelledby="water-title" className="flex flex-col rounded-card border border-hairline bg-surface p-3 shadow-e2">
      <BottleArt filled={bottles ?? 0} />
      <h2 id="water-title" className="mt-2.5 font-sans text-[13px] text-ink-muted">
        Hydration
      </h2>
      <p className="font-heading text-[26px] leading-tight text-ink">{bottles !== undefined ? `${bottles} of ${BOTTLE_TARGET}` : `0 of ${BOTTLE_TARGET}`}</p>
      <Button variant="secondary" size="sm" onClick={() => void addBottle()} className="mt-1.5 self-start" disabled={!scope}>
        <Plus aria-hidden="true" className="size-4" strokeWidth={2.4} />1 bottle
      </Button>
    </section>
  );

  const checklist = (
    <section aria-label="Recovery check-ins" className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
      <ul className="divide-y divide-hairline-soft">
        {[
          { label: "Sleep entered", done: sleepFrom === "entered" || sleepFrom === "wearable", onOpen: () => setPanel("sleep") },
          { label: "Hydration check", done: (waterMl ?? 0) > 0, onOpen: () => void (bottles === undefined || bottles < BOTTLE_TARGET ? addBottle() : undefined) },
          { label: "Soreness check", done: Object.keys(today?.soreness ?? {}).length > 0, onOpen: () => setPanel("soreness") },
        ].map((item) => (
          <li key={item.label}>
            <button type="button" onClick={item.onOpen} className="flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left">
              <Tick done={item.done} />
              <span className={cn("min-w-0 flex-1 text-[16px] font-semibold", item.done ? "text-ink-muted line-through" : "text-ink")}>{item.label}</span>
              <ChevronRight aria-hidden="true" className="size-5 text-ink" strokeWidth={2} />
            </button>
          </li>
        ))}
        <li className="flex min-h-14 items-center gap-3 px-4 py-3">
          <Tick done={connected} />
          <span className="min-w-0 flex-1">
            <span className="block text-[16px] font-semibold text-ink">Wearable sync</span>
            <span className="block text-[13px] text-ink-muted">{connected ? `${wearableLabel} fills in sleep` : "Fills in sleep from your watch"}</span>
          </span>
          {!connected && (
            <Link href="/app/settings" className={cn(secondarySm, "px-4")}>
              Connect
            </Link>
          )}
        </li>
      </ul>
    </section>
  );

  const tonight = (
    <section aria-labelledby="tonight-title" className="rounded-card border border-hairline bg-surface p-4 shadow-e2">
      <h2 id="tonight-title" className="font-sans text-[17px] font-semibold text-ink">
        Tonight
      </h2>
      <div className="mt-2.5 flex flex-wrap gap-2">
        <Link href="/app/log" className={cn(secondarySm, "min-h-11")}>
          <UtensilsCrossed aria-hidden="true" className="size-4" strokeWidth={2.2} />
          25g protein snack
        </Link>
        {capped && (
          <button type="button" onClick={() => setWhy(!why)} aria-expanded={why} className={cn(secondarySm, "min-h-11")}>
            <Activity aria-hidden="true" className="size-4" strokeWidth={2.2} />
            Why intensity is capped
          </button>
        )}
      </div>
      {why && readiness && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[14px] text-ink-muted">
          {holds("soreness") && sorest && <li>{AREA_LABEL[sorest.area]} soreness is {sorest.value} of 10.</li>}
          {holds("sleep") && <li>Sleep was short or restless.</li>}
          {holds("hydration") && <li>Water is under {BOTTLE_TARGET} bottles.</li>}
          <li>Readiness is an estimate, not a medical measure.</li>
        </ul>
      )}
    </section>
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[17px] font-bold text-primary-700">{readiness ? readiness.verdict : "Check in to see readiness"}</p>
        {sample && <SampleTag />}
      </div>
      {error && (
        <p role="alert" className="rounded-inner border border-rose-100 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          Not saved. {error}
        </p>
      )}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-5">
        <div className="min-w-0">{readinessBlock}</div>
        <div className="flex min-w-0 flex-col gap-4">
          {sorenessCard}
          <div className="hidden lg:block">{tonight}</div>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            {sleepCard}
            {waterCard}
          </div>
          {checklist}
          <div className="lg:hidden">{tonight}</div>
        </div>
      </div>
      <SleepSheet
        open={panel === "sleep"}
        onClose={() => setPanel(null)}
        initialMinutes={inputs.sleepMinutes ?? 450}
        initialQuality={inputs.sleepQuality ?? "ok"}
        onSave={(sleepMinutes, sleepQuality) => {
          if (!scope) return;
          const before = today;
          saveRecoveryEntry(scope, { sleepMinutes, sleepQuality }, day);
          setPanel(null);
          showUndo("Sleep saved", () => restoreRecoveryEntry(scope, before, day));
        }}
      />
      <SorenessSheet
        open={panel === "soreness"}
        onClose={() => setPanel(null)}
        initial={soreness}
        onSave={(next) => {
          if (!scope) return;
          const before = today;
          saveRecoveryEntry(scope, { soreness: next }, day);
          setPanel(null);
          showUndo("Soreness saved", () => restoreRecoveryEntry(scope, before, day));
        }}
      />
      {undoToast}
    </>
  );
}

function SleepSheet({
  open,
  onClose,
  initialMinutes,
  initialQuality,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initialMinutes: number;
  initialQuality: SleepQuality;
  onSave: (minutes: number, quality: SleepQuality) => void;
}) {
  const [draft, setDraft] = useState<{ hours: number; quality: SleepQuality } | null>(null);
  const hours = draft?.hours ?? Math.round((initialMinutes / 60) * 4) / 4;
  const quality = draft?.quality ?? initialQuality;
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setDraft(null);
          onClose();
        }
      }}
      eyebrow="Last night"
      title="Sleep"
      closeLabel="Close sleep"
      actions={
        <Button
          className="w-full"
          onClick={() => {
            onSave(Math.round(hours * 60), quality);
            setDraft(null);
          }}
        >
          Save sleep
        </Button>
      }
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[15px] font-semibold text-ink">Hours</span>
        <Stepper label="Hours slept" value={hours} onChange={(value) => setDraft({ hours: value, quality })} min={0} max={14} step={0.25} unit="h" repeat typed />
      </div>
      <fieldset className="mt-4">
        <legend className="text-[15px] font-semibold text-ink">How did you sleep?</legend>
        <div role="radiogroup" aria-label="Sleep quality" className="mt-2 grid grid-cols-3 gap-2">
          {(Object.keys(SLEEP_QUALITY_LABEL) as SleepQuality[]).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={quality === value}
              onClick={() => setDraft({ hours, quality: value })}
              className={cn(
                "fw-press min-h-11 rounded-full text-[14px] font-bold ring-inset",
                quality === value ? "bg-violet-50 text-violet-700 ring-2 ring-violet-500" : "bg-surface text-ink ring-1 ring-hairline-strong",
              )}
            >
              {SLEEP_QUALITY_LABEL[value]}
            </button>
          ))}
        </div>
      </fieldset>
    </Sheet>
  );
}

function SorenessSheet({
  open,
  onClose,
  initial,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  initial: Partial<Record<SorenessArea, number>>;
  onSave: (next: Partial<Record<SorenessArea, number>>) => void;
}) {
  const [draft, setDraft] = useState<Partial<Record<SorenessArea, number>> | null>(null);
  const values = draft ?? initial;
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setDraft(null);
          onClose();
        }
      }}
      eyebrow="Check in"
      title="How sore are you?"
      description="Feeds today's readiness. Skip an area if unsure."
      closeLabel="Close soreness"
      actions={
        <Button
          className="w-full"
          onClick={() => {
            onSave(values);
            setDraft(null);
          }}
        >
          Save soreness
        </Button>
      }
    >
      <div className="flex flex-col gap-2">
        {SORENESS_AREAS.map((area) => (
          <div key={area} role="radiogroup" aria-label={`${AREA_LABEL[area]} soreness`} className="grid grid-cols-[3.5rem_repeat(4,minmax(0,1fr))] items-center gap-1.5">
            <span className="text-[14px] text-ink-muted">{AREA_LABEL[area]}</span>
            {SORENESS_LEVELS.map((level) => {
              const checked = values[area] === level.value;
              return (
                <button
                  key={level.label}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  onClick={() => setDraft({ ...values, [area]: level.value })}
                  className={cn(
                    "fw-press min-h-11 rounded-full px-1 text-[14px] font-bold ring-inset",
                    !checked && "bg-surface text-ink ring-1 ring-hairline-strong",
                    checked && level.value === 0 && "bg-primary-700 text-white",
                    checked && level.value > 0 && "bg-rose-50 text-rose-700 ring-2 ring-rose-500",
                  )}
                >
                  {level.label}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </Sheet>
  );
}
