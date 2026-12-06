"use client";

import Link from "next/link";
import { ArrowUpRight, CircleAlert, MessageSquare, PanelRightClose } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import type { CoachConfirmSubject } from "@/lib/coach/types";
import { ConfirmCard, type CoachCardAction } from "@/components/coach/artifacts";
import type { ConfirmDay } from "@/components/coach/artifacts/ConfirmCard";

export type PendingConfirm = {
  id: string;
  toolName: string;
  input: unknown;
  prompt: string;
  token: string;
  subject?: CoachConfirmSubject;
  replaces?: string;
};

const fmt = (n: number) => Math.round(n).toLocaleString();

/** Where the change lands, for the page link beside the card. */
function pendingRoute(toolName: string) {
  if (/workout/.test(toolName)) return { href: "/app/workouts", label: "Open Move" };
  if (/grocery/.test(toolName)) return { href: "/app/grocery-list", label: "Open Groceries" };
  if (/goal|target|preferences/.test(toolName)) return { href: "/app/settings?section=targets", label: "Open Settings" };
  return { href: "/app/log", label: "Open Log" };
}

/** One line for the dock: what waits, and the value that moves. */
export function pendingSummary(pending: PendingConfirm, day?: ConfirmDay) {
  const args = (pending.input ?? {}) as Record<string, unknown>;
  const patch = (args.patch ?? {}) as Record<string, unknown>;
  const meal = typeof args.meal_id === "string" ? day?.meals?.find((m) => m.id === args.meal_id) : undefined;
  const subject: CoachConfirmSubject | undefined =
    pending.subject ??
    (meal
      ? {
          kind: "meal",
          name: meal.name,
          slot: meal.mealType,
          before: { calories: meal.items.reduce((sum, item) => sum + item.calories, 0), protein: 0, carbs: 0, fat: 0 },
        }
      : undefined);
  if (pending.toolName === "edit_meal") {
    const what = subject?.slot ?? "Meal";
    const title = `${what.charAt(0).toUpperCase()}${what.slice(1)} edit waits for your OK`;
    const kcal = typeof patch.kcal === "number" ? patch.kcal : null;
    const detail =
      kcal !== null && subject?.before ? `${fmt(subject.before.calories)} to ${fmt(kcal)} kcal` : subject?.name ?? "Review the change";
    return { title, detail };
  }
  if (pending.toolName === "delete_meal" || pending.toolName === "delete_workout") {
    return { title: "A removal waits for your OK", detail: subject?.name ?? pending.prompt };
  }
  return { title: "A change waits for your OK", detail: pending.prompt };
}

/** COA-02 phone and tablet: a slim dock above the composer that opens the review sheet. */
export function PendingDock({ pending, onReview, day }: { pending: PendingConfirm; onReview: () => void; day?: ConfirmDay }) {
  const { title, detail } = pendingSummary(pending, day);
  return (
    <div className="flex items-center gap-2.5 rounded-card border border-accent-200 bg-surface py-2 pr-2 pl-3 shadow-e3">
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-50 text-accent-700">
        <CircleAlert className="size-4" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-tight text-ink [overflow-wrap:anywhere]">{title}</p>
        <p className="line-clamp-2 text-xs text-ink-muted [overflow-wrap:anywhere]">{detail}</p>
      </div>
      <button
        type="button"
        onClick={onReview}
        className="fw-press inline-flex min-h-11 shrink-0 items-center rounded-full bg-primary-700 px-4 text-sm font-bold text-white hover:bg-primary-800"
      >
        Review
      </button>
    </div>
  );
}

function PendingLinks({ pending, onAsk }: { pending: PendingConfirm; onAsk?: () => void }) {
  const route = pendingRoute(pending.toolName);
  return (
    <div className="flex items-center justify-between gap-3">
      {onAsk ? (
        <button
          type="button"
          onClick={onAsk}
          className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-1.5 text-sm font-bold text-primary-700 hover:bg-primary-50"
        >
          <MessageSquare className="size-4" strokeWidth={2} aria-hidden="true" />
          Ask Coach about this
        </button>
      ) : (
        <span />
      )}
      <Link
        href={route.href}
        className="fw-press inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
      >
        {route.label}
        <ArrowUpRight className="size-4" strokeWidth={2} aria-hidden="true" />
      </Link>
    </div>
  );
}

export function PendingSheet({
  pending,
  open,
  onOpenChange,
  onAction,
  day,
}: {
  pending: PendingConfirm;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAction: (action: CoachCardAction) => void;
  day?: ConfirmDay;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow={<span className="text-accent-700">1 change waiting</span>}
      title="Review before saving"
      closeLabel="Close review"
    >
      <div className="space-y-3">
        <ConfirmCard
          {...pending}
          day={day}
          className="max-h-none"
          onAction={(action) => {
            onOpenChange(false);
            onAction(action);
          }}
        />
        <PendingLinks
          pending={pending}
          onAsk={() => {
            onOpenChange(false);
            onAction({ kind: "send_message", text: "Explain what will change if I confirm this." });
          }}
        />
      </div>
    </Sheet>
  );
}

/** COA-02 from 1024: the waiting change gets its own column beside the conversation. */
export function PendingColumn({
  pending,
  onAction,
  onHide,
  day,
}: {
  pending: PendingConfirm;
  onAction: (action: CoachCardAction) => void;
  onHide: () => void;
  day?: ConfirmDay;
}) {
  return (
    <section aria-labelledby="coach-pending-title" className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="coach-pending-title" className="type-eyebrow text-accent-700">1 change waiting</h2>
        <button
          type="button"
          onClick={onHide}
          className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
        >
          Hide
          <PanelRightClose className="size-4" strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <ConfirmCard {...pending} day={day} className="max-h-none" onAction={onAction} />
      <PendingLinks pending={pending} />
    </section>
  );
}
