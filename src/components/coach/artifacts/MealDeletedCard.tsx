"use client";

import { Check, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ArtifactCardProps } from "./contract";

type MealDeletedArtifact = {
  id: string;
  type: "meal_deleted";
  mealId: string;
  name: string;
};

/**
 * A removal receipt (README 8.9). The struck name and the always-present undo
 * are what keep it from reading like "logged".
 */
export function MealDeletedCard({
  artifact,
  onAction,
}: ArtifactCardProps<MealDeletedArtifact>) {
  const name = artifact.name || "meal";

  return (
    <div
      role="group"
      aria-label={`Deleted: ${name}`}
      data-own-edge
      className="flex max-w-full items-center gap-3 rounded-card border border-mint-line bg-mint-block px-3.5 py-3"
    >
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
      >
        <Check className="size-3.5" strokeWidth={3} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-snug text-ink">Deleted</p>
        <p className="mt-0.5 text-xs text-neutral-600 line-through [overflow-wrap:anywhere]">
          {name}
        </p>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={`Undo deleting ${name}`}
        onClick={() =>
          onAction({ kind: "invoke_tool", name: "undo_last_action", input: {} })
        }
        className="relative min-h-8 px-3 py-0 text-xs md:min-h-8 before:absolute before:inset-x-0 before:-inset-y-1.5 before:content-[''] shrink-0"
      >
        <Undo2 className="size-3.5" strokeWidth={2.4} />
        Undo
      </Button>
    </div>
  );
}
