"use client";

import Link from "next/link";
import { Check, CloudOff, RotateCcw } from "lucide-react";
import { coachToolLabel } from "@/lib/coach/tool-labels";

/** COA-08: named steps while Coach works, with a card-shaped skeleton for what comes back. */
export function WorkingSteps({ tools, writing }: { tools: string[]; writing: boolean }) {
  const steps = [{ key: "context", doing: "Read today's meals and recovery", done: tools.length > 0 || writing }].concat(
    tools.map((name, index) => ({
      key: `${name}-${index}`,
      doing: coachToolLabel(name).doing,
      done: index < tools.length - 1 || writing,
    })),
  );
  return (
    <div className="space-y-2" aria-live="polite">
      <ol className="relative w-fit max-w-[88%] space-y-2 rounded-card rounded-bl-tail border border-hairline bg-surface px-3.5 py-3">
        {steps.map((step) => (
          <li key={step.key} className="flex items-center gap-2.5 text-[15px] leading-snug text-ink">
            {step.done ? (
              <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white">
                <Check className="size-3" strokeWidth={3} />
              </span>
            ) : (
              <span aria-hidden="true" className="size-5 shrink-0 animate-spin rounded-full border-2 border-primary-100 border-t-primary-500 motion-reduce:animate-none" />
            )}
            <span className={step.done ? "" : "font-semibold"}>
              {step.doing}
              <span className="sr-only">{step.done ? ", done" : ", in progress"}</span>
            </span>
          </li>
        ))}
      </ol>
      {!writing && (
        <div aria-hidden="true" className="max-w-[88%] space-y-2.5 rounded-card border border-hairline bg-surface p-4">
          <div className="h-3 w-1/3 animate-pulse rounded-full bg-track motion-reduce:animate-none" />
          <div className="h-2.5 w-11/12 animate-pulse rounded-full bg-page motion-reduce:animate-none" />
          <div className="h-2.5 w-3/4 animate-pulse rounded-full bg-page motion-reduce:animate-none" />
        </div>
      )}
    </div>
  );
}

/** The error card says whether the day changed, and offers Try again or doing it by hand. */
export function TurnErrorCard({
  text,
  changed,
  startedWrite = false,
  canRetry,
  onRetry,
}: {
  text: string;
  changed: boolean;
  /** Coach began a tool that saves, and no save was acknowledged before it stopped. */
  startedWrite?: boolean;
  canRetry: boolean;
  onRetry: () => void;
}) {
  return (
    <div role="alert" className="max-w-[88%] rounded-card border border-rose-100 bg-rose-50 p-3.5">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface text-rose-700">
          <CloudOff className="size-4" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-bold text-rose-700">Coach could not answer that</p>
          <p className="mt-1 text-sm leading-normal text-rose-700">
            {changed
              ? "Part of this was saved before it stopped. Check today's log before you try again."
              : startedWrite
                ? "Coach had started a change when it stopped. Check today's log before you try again."
                : "Nothing in your day changed."}
          </p>
          {text && <p className="mt-1.5 whitespace-pre-line text-[13px] leading-normal text-ink-muted [overflow-wrap:anywhere]">{text}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {canRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-[13px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
              >
                <RotateCcw className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
                Try again
              </button>
            )}
            <Link href="/app/log" className="fw-press inline-flex min-h-11 items-center rounded-full px-3 text-[13px] font-bold text-primary-700 hover:bg-surface">
              Log it yourself
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
