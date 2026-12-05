"use client";

import { Undo2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ArtifactCardProps } from "./contract";

type UndoConfirmArtifact = {
  id: string;
  type: "undo_confirm";
  label: string;
};

/**
 * A record that no longer stands: the receipt after its Undo (README 8.9).
 * The "Undone" title and the struck label carry the reversal.
 */
export function UndoConfirmCard({ artifact }: ArtifactCardProps<UndoConfirmArtifact>) {
  const label = artifact.label || "last action";

  return (
    <div
      role="group"
      aria-label={`Undone: ${label}`}
      data-own-edge
      className="flex max-w-full items-center gap-3 rounded-card border border-mint-line bg-mint-block px-3.5 py-3"
    >
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
      >
        <Undo2 className="size-3.5" strokeWidth={2.4} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-snug text-ink">Undone</p>
        <p className="mt-0.5 text-xs text-neutral-600 line-through decoration-ink-subtle [overflow-wrap:anywhere]">
          {label}
        </p>
      </div>

      <Badge variant="neutral" size="sm" className="shrink-0 bg-surface">
        Reverted
      </Badge>
    </div>
  );
}
