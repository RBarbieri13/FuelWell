"use client";

import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CoachReceipt } from "./card-family";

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
    <CoachReceipt
      label={figure ? `${label}: ${figure}${unit ? ` ${unit}` : ""}` : label}
      title={label}
      detail={figure ? `${figure}${unit ? ` ${unit}` : ""}` : undefined}
      aside="Saved"
    />
  );
}
