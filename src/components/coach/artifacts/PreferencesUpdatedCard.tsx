"use client";

import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ArtifactSpec, CoachDaySnapshot } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

type PreferencesUpdatedArtifact = ArtifactSpec & {
  patch: Partial<CoachDaySnapshot["preferences"]>;
};

type PreferenceRow = {
  label: string;
  values: string[];
  /** Allergies carry a safety consequence, so they never sit in the neutral role. */
  tone: "default" | "warning" | "neutral";
};

export function PreferencesUpdatedCard({ artifact }: ArtifactCardProps<PreferencesUpdatedArtifact>) {
  const patch = artifact.patch ?? {};

  const rows: PreferenceRow[] = [];
  if (patch.diets !== undefined) {
    rows.push({ label: "Diet", values: patch.diets, tone: "default" });
  }
  if (patch.allergies !== undefined) {
    rows.push({ label: "Allergies", values: patch.allergies, tone: "warning" });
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
    <div
      role="group"
      aria-label="Preferences updated"
      data-own-edge
      className="max-w-full rounded-card border border-mint-line bg-mint-block px-3.5 py-3"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
        >
          <Check className="size-3.5" strokeWidth={3} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold leading-snug text-ink [overflow-wrap:anywhere]">
            Preferences updated
          </p>
          {rows.length > 0 && (
            <p className="mt-0.5 text-xs text-neutral-600">
              {rows.map((row) => row.label).join(" · ")}
            </p>
          )}
        </div>
        {rows.length > 0 && (
          <Badge variant="success" size="sm" dot className="shrink-0 bg-surface">
            Saved
          </Badge>
        )}
      </div>

      {rows.length === 0 ? (
        <p className="mt-3 rounded-inner bg-surface px-3.5 py-3 text-sm leading-normal text-ink-muted">
          No changes applied
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-inner bg-surface">
          {rows.map((row) => (
            <li
              key={row.label}
              className="grid grid-cols-[4.75rem_minmax(0,1fr)] items-start gap-3 px-3.5 py-3"
            >
              <div className="mt-0.5 text-[13px] font-semibold text-ink-muted">
                {row.label}
              </div>
              <div className="flex min-w-0 flex-wrap gap-1.5">
                {row.values.length > 0 ? (
                  row.values.map((value) => (
                    <Badge
                      key={value}
                      variant={row.tone}
                      size="sm"
                      dot={row.tone === "warning"}
                      className="max-w-full capitalize"
                    >
                      <span className="min-w-0 break-words">{value}</span>
                    </Badge>
                  ))
                ) : (
                  <span className="inline-flex items-center rounded-full bg-page px-2 py-0.5 text-xs font-bold text-ink-muted">
                    none
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
