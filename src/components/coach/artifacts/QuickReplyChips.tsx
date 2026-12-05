"use client";

import { CornerDownLeft, MessageSquareDashed } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactCardProps } from "./contract";

type QuickRepliesArtifact = {
  id: string;
  type: "quick_replies";
  question: string;
  options: string[];
};

export function QuickReplyChips({
  artifact,
  onAction,
}: ArtifactCardProps<QuickRepliesArtifact>) {
  const options = artifact.options ?? [];

  return (
    <Card padding="sm" className="max-w-full">
      <h3 className="type-card-title text-ink">{artifact.question}</h3>
      {options.length === 0 ? (
        <EmptyState
          size="inline"
          icon={MessageSquareDashed}
          title="Nothing to pick from"
          description="No options to choose from. Type your answer instead."
          className="mt-3"
        />
      ) : (
        <div
          role="group"
          aria-label={artifact.question}
          className="fw-artifact-actions mt-3 flex flex-wrap gap-2"
        >
          {options.map((option, i) => (
            <Chip
              key={`${option}-${i}`}
              kind="choice"
              aria-label={`Reply: ${option}`}
              onClick={() => onAction({ kind: "send_message", text: option })}
              style={{ animationDelay: `${Math.min(i, 5) * 45}ms` }}
              // The return glyph says "this sends", so a chip never reads as a filter.
              className="max-w-full px-4 duration-300 ease-out-soft animate-in fade-in slide-in-from-bottom-1"
            >
              <span className="min-w-0 truncate">{option}</span>
              <CornerDownLeft
                aria-hidden="true"
                className="size-3.5 shrink-0 text-primary-700"
                strokeWidth={2}
              />
            </Chip>
          ))}
        </div>
      )}
    </Card>
  );
}
