"use client";

import { Button } from "@/components/ui/button";
import type { CoachCardAction } from "./contract";

export type ConfirmCardProps = {
  toolName: string;
  input: unknown;
  prompt: string;
  token: string;
  onAction: (action: CoachCardAction) => void;
};

/** Meal items arrive as objects; without this they print as "[object Object]". */
function describeListEntry(entry: unknown): string {
  if (!entry || typeof entry !== "object") return String(entry);
  const named = (entry as { name?: unknown }).name;
  return typeof named === "string" && named ? named : JSON.stringify(entry);
}

/** Show the complete validated change, including meal edits and allergy lists. */
function summarizeInput(input: unknown): Array<{ key: string; value: string }> {
  if (!input || typeof input !== "object" || Array.isArray(input)) return [];
  return Object.entries(input).flatMap(([key, value]) => {
    if (value === undefined || value === null) return [];
    if (Array.isArray(value)) return [{ key, value: value.map(describeListEntry).join(", ") || "(empty list)" }];
    if (typeof value === "object") return summarizeInput(value);
    return [{ key: key.replaceAll("_", " "), value: String(value) }];
  });
}

/**
 * The gate in front of every Coach tool call that changes data. The coral edge
 * and eyebrow keep it from reading like the receipts it sits next to in the
 * transcript; `data-own-edge` stops the artifact scope from repainting that edge.
 */
export function ConfirmCard({ toolName, input, prompt, token, onAction }: ConfirmCardProps) {
  const actionLabel = toolName.replaceAll("_", " ");
  const details = summarizeInput(input);

  return (
    <div
      role="group"
      aria-label={`Confirmation required: ${actionLabel}`}
      data-own-edge
      // The action panel that shows this card does not scroll, and a card taller than the
      // panel pushed its own buttons out of reach. The card keeps to the panel's room at
      // both layouts and scrolls what it says, so Yes and Cancel always stay on screen.
      className="flex max-h-[max(12rem,min(calc(72vh-18rem),calc(100vh-31rem)))] max-w-full flex-col overflow-hidden rounded-card border border-accent-200 bg-surface shadow-e2"
    >
      <div
        role="region"
        aria-label={`What ${actionLabel} will change`}
        tabIndex={0}
        className="min-h-0 overflow-y-auto px-3.5 pt-3.5 pb-3 focus-visible:outline-none! focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600"
      >
        <p className="type-eyebrow text-accent-700">Needs your confirmation</p>
        <p className="type-card-title mt-1.5 text-[19px] text-ink [overflow-wrap:anywhere]">
          {prompt}
        </p>

        <div className="mt-2.5">
          <span className="inline-flex max-w-full items-center rounded-full bg-accent-50 px-2.5 py-1 text-xs font-bold text-accent-700">
            <span className="min-w-0 truncate">{actionLabel}</span>
          </span>

          {details.length > 0 && (
            <dl className="mt-2.5 divide-y divide-hairline-soft overflow-hidden rounded-inner bg-page">
              {details.map((detail) => (
                <div
                  key={detail.key}
                  className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-baseline gap-3 px-3 py-2"
                >
                  <dt className="min-w-0 truncate text-xs font-semibold capitalize text-ink-muted">
                    {detail.key}
                  </dt>
                  <dd className="min-w-0 break-words text-[13px] font-semibold text-ink">
                    {detail.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      <div className="shrink-0 border-t border-hairline-soft px-3.5 pt-3 pb-3.5">
        <div className="fw-artifact-actions grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="primary"
            aria-label={`Confirm ${actionLabel}`}
            onClick={() => onAction({ kind: "confirm_tool", name: toolName, input, token })}
            className="w-full"
          >
            Yes, do it
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-label="Cancel this action"
            onClick={() => onAction({ kind: "cancel_confirm", name: toolName, input, token })}
            className="w-full"
          >
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
