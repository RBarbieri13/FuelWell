"use client";

import { CalendarDays, ChefHat, CirclePlus, Dumbbell, MessageSquare, ShoppingBasket, type LucideIcon } from "lucide-react";
import type { ArtifactCardProps } from "./contract";

type QuickRepliesArtifact = {
  id: string;
  type: "quick_replies";
  question: string;
  options: string[];
};

/** The icon names what the reply does, read from its words, so it never decorates. */
function replyIcon(option: string): LucideIcon {
  const text = option.toLowerCase();
  if (/grocer|shopping|list/.test(text)) return ShoppingBasket;
  if (/\blog\b|add .*(meal|food)|track/.test(text)) return CirclePlus;
  if (/workout|lift|train|run|ride|session|cardio/.test(text)) return Dumbbell;
  if (/recipe|cook/.test(text)) return ChefHat;
  if (/plan|week|tomorrow/.test(text)) return CalendarDays;
  return MessageSquare;
}

/** COA-12: suggested replies as one scrolling row of chips right under Coach's message. */
export function QuickReplyChips({ artifact, onAction }: ArtifactCardProps<QuickRepliesArtifact>) {
  const options = artifact.options ?? [];
  if (options.length === 0) return null;

  return (
    <div role="group" aria-label={artifact.question || "Suggested replies"} data-own-edge className="fw-rich-scroll -mx-1 flex gap-2 px-1 py-1 [scrollbar-width:none]">
      {options.map((option, i) => {
        const Icon = replyIcon(option);
        return (
          <button
            key={`${option}-${i}`}
            type="button"
            aria-label={`Reply: ${option}`}
            onClick={() => onAction({ kind: "send_message", text: option })}
            style={{ animationDelay: `${Math.min(i, 5) * 45}ms` }}
            className="fw-press inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-4 text-sm font-bold text-primary-800 shadow-e2 ring-1 ring-inset ring-hairline-strong transition-colors duration-300 ease-out-soft animate-in fade-in slide-in-from-bottom-1 hover:bg-primary-50"
          >
            <Icon aria-hidden="true" className="size-4 shrink-0 text-primary-700" strokeWidth={2} />
            {option}
          </button>
        );
      })}
    </div>
  );
}
