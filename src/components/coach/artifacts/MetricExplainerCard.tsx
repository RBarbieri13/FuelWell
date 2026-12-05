"use client";

import { Info } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";

type MetricExplainerArtifact = ArtifactSpec & {
  metric: string;
  title: string;
  body: string;
  currentValue: string;
};

export function MetricExplainerCard({ artifact }: ArtifactCardProps<MetricExplainerArtifact>) {
  const body = artifact.body?.trim();

  return (
    <Card padding="sm">
      <p className="type-eyebrow text-primary-700">How it works</p>
      <h3 className="type-card-title mt-1 text-ink">{artifact.title || "Metric"}</h3>

      {body ? (
        <p className="mt-2 max-w-prose text-sm leading-normal text-ink-muted">{body}</p>
      ) : (
        <EmptyState
          size="inline"
          icon={Info}
          title="No explanation available"
          description="Ask the coach to explain this metric and the write-up appears here."
        />
      )}

      {artifact.currentValue && (
        /* The live figure is the point of the card, so it gets a tile of its
           own rather than trailing the paragraph as body copy. */
        <div className="mt-3 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-inner bg-page px-3 py-2.5">
          <span className="text-xs font-semibold text-ink-muted">Now</span>
          <span className="type-figure min-w-0 text-ink [overflow-wrap:anywhere]">
            {artifact.currentValue}
          </span>
        </div>
      )}
    </Card>
  );
}
