"use client";

import Link from "next/link";
import { ArrowUpRight, MessageSquare } from "lucide-react";
import type { ArtifactSpec } from "@/lib/coach/types";

type FollowUp = { prompt: string; route?: { href: string; label: string } };

/**
 * The next question for the newest card, carried over from the old action drawer. A page link is
 * added only where the card has none of its own: stats and target cards.
 */
export function followUpFor(artifact: ArtifactSpec): FollowUp | null {
  switch (artifact.type) {
    case "grocery_list":
      return { prompt: "Review my grocery list and tell me the next best shopping move." };
    case "meal_logged":
    case "meal_deleted":
    case "todays_plate":
    case "meal_suggestions":
    case "food_search_results":
      return { prompt: "Review today's meals and macros after this change." };
    case "workout_logged":
    case "workout_plan":
    case "workout_session":
    case "workout_suggestions":
      return { prompt: "Review this workout against my recent training and recovery." };
    case "recipe_list":
    case "recipe_detail":
    case "meal_plan":
      return { prompt: "Turn this into a practical meal plan and grocery list." };
    case "preferences_updated":
    case "target_change_proposal":
    case "goal_progress":
    case "weekly_goal_review":
      return {
        prompt: "Explain how this affects my calorie target and macros.",
        route: { href: "/app/settings?section=targets", label: "Open Settings" },
      };
    case "macro_history":
    case "inflows_outflows":
    case "weight_trend":
    case "daily_recap":
    case "health_score":
    case "metric_explainer":
      return {
        prompt: "Summarize the pattern and tell me what to change next.",
        route: { href: "/app/daily-review", label: "Open Daily review" },
      };
    default:
      return null;
  }
}

export function CoachFollowUp({ followUp, onAsk }: { followUp: FollowUp; onAsk: (prompt: string) => void }) {
  return (
    <div className="flex max-w-[92%] min-w-0 flex-wrap items-center gap-2" data-testid="coach-follow-up">
      <button
        type="button"
        onClick={() => onAsk(followUp.prompt)}
        className="fw-press inline-flex min-h-11 max-w-full min-w-0 items-center gap-1.5 rounded-full bg-surface px-3.5 py-2 text-left text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
      >
        <MessageSquare className="size-3.5 shrink-0" strokeWidth={2.2} aria-hidden="true" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{followUp.prompt}</span>
      </button>
      {followUp.route && (
        <Link
          href={followUp.route.href}
          className="fw-press inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold text-primary-700 hover:bg-primary-50"
        >
          {followUp.route.label}
          <ArrowUpRight className="size-4" strokeWidth={2} aria-hidden="true" />
        </Link>
      )}
    </div>
  );
}
