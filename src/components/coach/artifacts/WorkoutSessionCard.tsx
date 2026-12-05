"use client";

import { Activity, Flag, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils/cn";
import { usePreviewIdentity } from "@/components/auth/preview-identity";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

type LoggedSet = { exercise: string; weightKg: number; reps: number };

type WorkoutSessionArtifact = ArtifactSpec & {
  sessionId: string;
  plan?: { focus: string; durationMin: number } | null;
  loggedSets: LoggedSet[];
  status: string;
};

export function WorkoutSessionCard({ artifact, onAction }: ArtifactCardProps<WorkoutSessionArtifact>) {
  const preview = usePreviewIdentity();
  const sets = artifact.loggedSets ?? [];
  const planName = artifact.plan
    ? `${artifact.plan.focus.replace(/_/g, " ")} workout`
    : "Workout session";
  const isActive = artifact.status === "active";

  return (
    <Card padding="sm" className="min-w-0 max-w-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="type-eyebrow tracking-[0.14em] text-primary-700">Session</div>
          {/* `capitalize` stays a CSS concern so the underlying focus string is
              untouched; only the heading is transformed. */}
          <h3 className="type-card-title mt-1.5 capitalize text-ink">{planName}</h3>
          {sets.length > 0 && (
            <p className="mt-1 text-sm leading-normal text-ink-muted">
              {`${sets.length} set${sets.length === 1 ? "" : "s"} logged`}
            </p>
          )}
        </div>
        <Badge
          variant={isActive ? "success" : "neutral"}
          size="sm"
          dot
          className="shrink-0 capitalize"
        >
          {isActive ? "Active" : artifact.status}
        </Badge>
      </div>

      {sets.length === 0 ? (
        <EmptyState
          size="inline"
          icon={Activity}
          title="No sets logged yet"
          description="Type a set below and it lands here."
          className="mt-3"
        />
      ) : (
        <ul className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
          {sets.map((s, i) => {
            const latest = i === sets.length - 1;
            return (
              <li
                key={`${s.exercise}-${i}`}
                className={cn(
                  "grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 px-3.5 py-2.5 text-sm",
                  latest && "bg-mint-block"
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "text-right text-xs",
                    latest ? "font-bold text-primary-700" : "text-ink-muted"
                  )}
                >
                  {i + 1}
                </span>
                <span
                  className={cn(
                    "min-w-0 truncate",
                    latest ? "font-bold text-ink" : "font-semibold text-ink-muted"
                  )}
                >
                  {s.exercise}
                </span>
                {/* Load and reps are the payload of the row — shrink-0 so they
                    are never the thing that gets cut. */}
                <span
                  className={cn(
                    "shrink-0 text-right",
                    latest ? "font-bold text-primary-800" : "text-ink-muted"
                  )}
                >
                  {s.weightKg > 0 ? `${Math.round(s.weightKg * 2.20462)} lb x ` : ""}
                  {s.reps} reps
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {preview ? <p className="mt-3 text-sm text-ink-muted">Sign in to track sets in a saved session.</p> : <>
      <p className="mt-3 flex items-start gap-2 rounded-inner bg-page px-3.5 py-2.5 text-[13px] leading-normal text-ink-muted">
        <Info
          aria-hidden="true"
          strokeWidth={2}
          className="mt-0.5 size-3.5 shrink-0 text-ink-muted"
        />
        <span className="min-w-0">
          Log sets by typing e.g. &ldquo;bench 135 lb x 8&rdquo;
        </span>
      </p>

      <Button
        type="button"
        size="md"
        aria-label="Finish workout and log it"
        onClick={() => onAction({ kind: "invoke_tool", name: "end_workout_session", input: {} })}
        className="mt-3 w-full"
      >
        <Flag className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
        Finish workout
      </Button></>}
    </Card>
  );
}
