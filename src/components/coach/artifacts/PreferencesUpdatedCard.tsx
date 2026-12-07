"use client";

import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ArtifactSpec, CoachDaySnapshot } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CardPageLink, CoachCard } from "./card-family";

type PreferencesUpdatedArtifact = ArtifactSpec & {
  patch: Partial<CoachDaySnapshot["preferences"]>;
};

type PreferenceRow = {
  label: string;
  values: string[];
  /** Allergies carry a safety consequence, so they never sit in the neutral role. */
  tone: "default" | "alert" | "neutral";
};

export function PreferencesUpdatedCard({ artifact }: ArtifactCardProps<PreferencesUpdatedArtifact>) {
  const patch = artifact.patch ?? {};

  const rows: PreferenceRow[] = [];
  if (patch.diets !== undefined) {
    rows.push({ label: "Diet", values: patch.diets, tone: "default" });
  }
  if (patch.allergies !== undefined) {
    rows.push({ label: "Allergies", values: patch.allergies, tone: "alert" });
  }
  if (patch.likes !== undefined) {
    rows.push({ label: "Likes", values: patch.likes, tone: "neutral" });
  }
  if (patch.dislikes !== undefined) {
    rows.push({ label: "Dislikes", values: patch.dislikes, tone: "neutral" });
  }
  if (patch.units !== undefined) {
    rows.push({ label: "Units", values: [patch.units], tone: "neutral" });
  }

  return (
    <CoachCard
      icon={Check}
      eyebrow="Saved"
      title="Preferences updated"
      meta={rows.length > 0 ? rows.map((row) => row.label).join(" · ") : undefined}
      label="Preferences updated"
      actions={<CardPageLink href="/app/settings?section=units">Open Settings</CardPageLink>}
    >
      {rows.length === 0 ? (
        <p className="rounded-inner bg-page px-3.5 py-3 text-sm leading-normal text-ink-muted">No changes applied</p>
      ) : (
        <ul className="divide-y divide-hairline-soft overflow-hidden rounded-inner bg-page">
          {rows.map((row) => (
            <li key={row.label} className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-start gap-3 px-3.5 py-3">
              <div className="mt-0.5 text-[13px] font-semibold text-ink-muted">{row.label}</div>
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {row.values.length > 0 ? (
                  row.values.map((value) => (
                    <Badge key={value} variant={row.tone} size="sm" dot={row.tone === "alert"} className="max-w-full capitalize">
                      <span className="min-w-0 break-words">{value}</span>
                    </Badge>
                  ))
                ) : (
                  <span className="inline-flex items-center rounded-full bg-surface px-2 py-0.5 text-xs font-bold text-ink-muted">none</span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </CoachCard>
  );
}
