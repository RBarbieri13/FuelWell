"use client";

import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

type BodyLogConfirmArtifact = ArtifactSpec & {
  kind: "weight" | "mood" | "water";
  value: number;
  unit?: string;
  displayValue?: string;
};

function kgToLb(value: number) {
  return Math.round(value * 2.20462 * 10) / 10;
}

export function BodyLogConfirmCard({ artifact }: ArtifactCardProps<BodyLogConfirmArtifact>) {
  const { kind, value } = artifact;

  let label = "Logged";
  let figure = "";
  let unit = "";

  switch (kind) {
    case "weight":
      label = "Weight logged";
      figure = String(
        artifact.unit === "lb" ? Math.round(value * 10) / 10 : kgToLb(value)
      );
      unit = "lb";
      break;
    case "mood":
      label = "Mood logged";
      figure = `${Math.round(value)}/5`;
      break;
    case "water":
      label = "Water logged";
      figure = String(Math.round(value));
      unit = "ml";
      break;
    default:
      break;
  }

  return (
    <div
      role="group"
      aria-label={figure ? `${label}: ${figure}${unit ? ` ${unit}` : ""}` : label}
      data-own-edge
      className="flex max-w-full items-center gap-3 rounded-card border border-mint-line bg-mint-block px-3.5 py-3"
    >
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-snug text-ink">{label}</p>
        {figure && (
          <p className="mt-0.5 text-xs text-neutral-600 [overflow-wrap:anywhere]">
            {figure}
            {unit && ` ${unit}`}
          </p>
        )}
      </div>

      <Badge variant="success" size="sm" dot className="shrink-0 bg-surface">
        Saved
      </Badge>
    </div>
  );
}
