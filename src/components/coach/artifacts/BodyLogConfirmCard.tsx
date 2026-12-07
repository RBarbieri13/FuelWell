"use client";

import type { ArtifactSpec } from "@/lib/coach/types";
import { useUnits } from "@/components/settings/use-units";
import { weightUnitFor } from "@/lib/progress-view";
import type { ArtifactCardProps } from "./contract";
import { CoachReceipt } from "./card-family";
import { loggedWeightLabel } from "./weight-label";

type BodyLogConfirmArtifact = ArtifactSpec & {
  kind: "weight" | "mood" | "water";
  value: number;
  unit?: string;
  displayValue?: string;
};

export function BodyLogConfirmCard({ artifact }: ArtifactCardProps<BodyLogConfirmArtifact>) {
  const { kind, value } = artifact;
  const weightUnit = weightUnitFor(useUnits().units);

  let label = "Logged";
  let figure = "";
  let unit = "";

  switch (kind) {
    case "weight":
      label = "Weight logged";
      figure = loggedWeightLabel(artifact, weightUnit);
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
    <CoachReceipt
      label={figure ? `${label}: ${figure}${unit ? ` ${unit}` : ""}` : label}
      title={label}
      detail={figure ? `${figure}${unit ? ` ${unit}` : ""}` : undefined}
      aside="Saved"
    />
  );
}
