"use client";

import { ClipboardList } from "lucide-react";
import { ProgressMeter } from "@/components/ui/progress-meter";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CardPill, CoachCard } from "./card-family";

type Macros = { calories: number; protein: number; carbs: number; fat: number };

type DailyRecapArtifact = ArtifactSpec & {
  totals: Macros;
  targets: Macros;
  mealCount: number;
  workoutCount: number;
  highlights: string[];
  nextMove: string;
};

const BARS: Array<{ key: keyof Macros; label: string; color: string; unit: string }> = [
  { key: "calories", label: "Calories", color: "var(--color-macro-calories)", unit: "kcal" },
  { key: "protein", label: "Protein", color: "var(--color-macro-protein)", unit: "g" },
  { key: "carbs", label: "Carbs", color: "var(--color-macro-carbs)", unit: "g" },
  { key: "fat", label: "Fat", color: "var(--color-macro-fat)", unit: "g" },
];

function headline(totals: Macros, targets: Macros) {
  const pct = (key: keyof Macros) => (targets[key] > 0 ? totals[key] / targets[key] : 0);
  const day = pct("calories");
  const protein = pct("protein") - day;
  const carbs = pct("carbs") - day;
  if (totals.calories === 0) return "Nothing logged yet";
  if (pct("calories") > 1) return "Over today's calories";
  if (protein > 0.1 && carbs < -0.1) return "Protein ahead, carbs low";
  if (protein > 0.1) return "Protein ahead of pace";
  if (protein < -0.1) return "Protein behind pace";
  return "On pace for today";
}

export function DailyRecapCard({ artifact, onAction }: ArtifactCardProps<DailyRecapArtifact>) {
  const totals = artifact.totals ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const targets = artifact.targets ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
  const highlights = artifact.highlights ?? [];
  const meals = artifact.mealCount ?? 0;
  const workouts = artifact.workoutCount ?? 0;

  return (
    <CoachCard
      icon={ClipboardList}
      eyebrow="Daily recap"
      aside={`${meals} ${meals === 1 ? "meal" : "meals"} · ${workouts} ${workouts === 1 ? "workout" : "workouts"}`}
      title={headline(totals, targets)}
      label="Daily recap"
      actions={
        artifact.nextMove ? (
          <CardPill primary className="min-w-0 shrink py-2 text-left leading-snug" aria-label="Ask the coach about this next move" onClick={() => onAction({ kind: "send_message", text: artifact.nextMove })}>
            {artifact.nextMove}
          </CardPill>
        ) : undefined
      }
    >
      <div className="space-y-3">
        {BARS.map(({ key, label, color, unit }) => {
          const value = totals[key];
          const target = targets[key];
          const over = target > 0 && value > target;
          return (
            <div key={key}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[13px]">
                <span className="min-w-0 font-bold text-ink">{label}</span>
                <span className={over ? "font-bold text-rose-700" : "text-ink-muted"}>
                  <b className={over ? undefined : "font-bold text-ink"}>{formatValue(value, unit)}{unit === "g" ? "g" : ""}</b>
                  {` / ${formatValue(target, unit)}${unit === "g" ? "g" : ` ${unit}`}`}
                </span>
              </div>
              <ProgressMeter
                className="mt-1.5"
                size="sm"
                value={value}
                target={target}
                color={color}
                label={`${label}: ${formatValue(value, unit)} of ${formatValue(target, unit)} ${unit}${over ? ", over target" : ""}`}
              />
            </div>
          );
        })}
      </div>
      {highlights.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {highlights.map((h, i) => (
            <li key={i} className="flex gap-2 text-[13px] leading-normal text-ink-muted">
              <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-primary-500" />
              <span className="min-w-0">{h}</span>
            </li>
          ))}
        </ul>
      )}
    </CoachCard>
  );
}

function formatValue(value: number, unit: string): string {
  return unit === "kcal" ? Math.round(value).toLocaleString() : `${Math.round(value * 10) / 10}`;
}
