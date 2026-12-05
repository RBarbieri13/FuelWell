"use client";

import { Check, Lightbulb } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { MacroTargets } from "@/lib/fuelwell-data";
import type { ArtifactCardProps } from "./contract";

type WeeklyGoalReviewArtifact = {
  id: string;
  type: "weekly_goal_review";
  summary: string;
  targets: MacroTargets;
  evidence: string[];
  recommendation: string;
};

export function WeeklyGoalReviewCard({ artifact }: ArtifactCardProps<WeeklyGoalReviewArtifact>) {
  const targets = artifact.targets;
  const evidence = artifact.evidence ?? [];
  // Same tints as the recipe-sheet macro tiles, so a target cell and the same
  // nutrient elsewhere in the transcript read as one quantity.
  const cells: Array<{ label: string; value: string; tile: string }> = [
    { label: "kcal", value: `${targets.calories}`, tile: "bg-page text-ink" },
    { label: "protein", value: `${targets.protein}g`, tile: "bg-sky-50 text-sky-700" },
    { label: "carbs", value: `${targets.carbs}g`, tile: "bg-lemon-50 text-lemon-700" },
    { label: "fat", value: `${targets.fat}g`, tile: "bg-accent-50 text-accent-700" },
  ];

  return (
    <Card padding="sm" className="max-w-full">
      <div className="type-eyebrow tracking-[0.14em] text-primary-700">Weekly goal review</div>
      <h3 className="type-card-title mt-1.5 text-ink">{artifact.summary}</h3>

      <div className="mt-4">
        <p className="text-xs font-semibold text-ink-muted">Current target</p>
        <dl className="mt-2 grid grid-cols-2 gap-1.5 min-[380px]:grid-cols-4">
          {cells.map((cell) => (
            <div
              key={cell.label}
              className={`flex min-w-0 flex-col-reverse rounded-inner px-2 py-2.5 text-center ${cell.tile}`}
            >
              <dt className="mt-1 truncate text-xs font-semibold">{cell.label}</dt>
              <dd className="type-figure truncate text-[20px]">{cell.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      {evidence.length > 0 && (
        <ul className="mt-4 space-y-2">
          {evidence.map((item) => (
            <li key={item} className="flex gap-2.5 text-[13px] leading-normal text-ink-muted">
              <span
                aria-hidden="true"
                className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-mint-block text-primary-700"
              >
                <Check className="size-2.5" strokeWidth={3} />
              </span>
              <span className="min-w-0">{item}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex items-start gap-2.5 rounded-inner bg-page px-3.5 py-3">
        <Lightbulb
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-primary-700"
          strokeWidth={2}
        />
        <p className="min-w-0 text-sm font-semibold leading-normal text-ink">
          {artifact.recommendation}
        </p>
      </div>
    </Card>
  );
}
