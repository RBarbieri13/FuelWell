"use client";

import { Dumbbell, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

type WorkoutSuggestion = {
  focus: string;
  durationMin: number;
  why: string;
  planPreview?: string[];
};

type WorkoutSuggestionsArtifact = ArtifactSpec & {
  suggestions: WorkoutSuggestion[];
};

export function WorkoutSuggestionsCard({
  artifact,
  onAction,
}: ArtifactCardProps<WorkoutSuggestionsArtifact>) {
  const suggestions = artifact.suggestions ?? [];

  if (suggestions.length === 0) {
    return (
      <Card padding="sm" className="min-w-0 max-w-full">
        <EmptyState
          size="inline"
          icon={Dumbbell}
          title="No suggestions right now"
          description="Ask for a focus or a time budget and the coach will build one."
        />
      </Card>
    );
  }

  return (
    <Card padding="sm" className="min-w-0 max-w-full">
      <div className="type-eyebrow tracking-[0.14em] text-primary-700">Coach picks</div>
      <h3 className="type-card-title mt-1.5 text-ink">Workout ideas</h3>
      <p className="mt-1 text-sm leading-normal text-ink-muted">
        {`${suggestions.length} option${suggestions.length === 1 ? "" : "s"} · tap one to build the full plan`}
      </p>

      <ul className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
        {suggestions.map((s, i) => {
          const focusLabel = s.focus.replace(/_/g, " ");
          const preview = s.planPreview ?? [];
          return (
            <li key={`${s.focus}-${i}`} className="px-3.5 py-3">
              <div className="fw-artifact-mobile-stack flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold capitalize leading-snug text-ink">{focusLabel}</p>
                  <p className="mt-1">
                    <Badge variant="neutral" size="sm">
                      <Timer className="size-3" strokeWidth={2.25} aria-hidden="true" />
                      {Math.round(s.durationMin)} min
                    </Badge>
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  aria-label={`Plan a ${focusLabel} workout, ${Math.round(s.durationMin)} minutes`}
                  onClick={() =>
                    onAction({
                      kind: "invoke_tool",
                      name: "plan_workout",
                      input: { focus: s.focus, duration_min: s.durationMin },
                    })
                  }
                  className="shrink-0"
                >
                  Plan it
                </Button>
              </div>

              {s.why && (
                <p className="mt-2 text-sm leading-normal text-ink-muted">{s.why}</p>
              )}

              {preview.length > 0 && (
                <div className="mt-2.5">
                  {/* Bare chips read as tags; the kicker says what they are. */}
                  <p className="type-eyebrow tracking-[0.14em] text-primary-700">Includes</p>
                  <ul className="mt-1.5 flex flex-wrap gap-1">
                    {preview.map((move, moveIndex) => (
                      <li
                        key={`${move}-${moveIndex}`}
                        className="max-w-full truncate rounded-full bg-page px-2.5 py-1 text-xs font-bold text-ink-muted"
                      >
                        {move}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
