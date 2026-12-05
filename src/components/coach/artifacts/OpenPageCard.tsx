"use client";

import { ArrowRight, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ArtifactCardProps } from "./contract";

type OpenPageArtifact = {
  id: string;
  type: "open_page";
  route: string;
  reason: string;
};

export function OpenPageCard({
  artifact,
  onAction,
}: ArtifactCardProps<OpenPageArtifact>) {
  return (
    <div className="fw-artifact-mobile-stack group flex max-w-full items-center justify-between gap-3 rounded-card border border-hairline bg-surface p-4 shadow-e2">
      <div className="flex min-w-0 items-start gap-3">
        <ExternalLink
          aria-hidden="true"
          className="mt-0.5 size-5 shrink-0 text-primary-700"
          strokeWidth={2}
        />
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-snug text-ink [overflow-wrap:anywhere]">
            {artifact.reason || "There is a page for this."}
          </p>
          {artifact.route && (
            <span className="mt-1.5 inline-flex max-w-full items-center rounded-full bg-page px-2.5 py-1 font-mono text-xs font-bold text-ink-muted">
              <span className="min-w-0 truncate">{artifact.route}</span>
            </span>
          )}
        </div>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={`Open ${artifact.route}`}
        onClick={() => onAction({ kind: "open_route", route: artifact.route })}
        className="shrink-0"
      >
        Open
        <ArrowRight
          className="size-3.5 transition-transform duration-200 ease-out-soft motion-safe:group-hover:translate-x-0.5"
          strokeWidth={2.4}
        />
      </Button>
    </div>
  );
}
