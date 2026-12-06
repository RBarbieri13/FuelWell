import Link from "next/link";
import { Check } from "lucide-react";
import { SMALL_LINK } from "@/components/dashboard/next-step-mint";
import { cn } from "@/lib/utils/cn";
import type { FirstDayStep } from "@/lib/first-day";

/** TDY-04: three first steps, each with its own button, ticked as they happen. */
export function FirstDayGuide({
  steps,
  weightDetail,
  onLogWeight,
  onAskCoach,
  className,
}: {
  steps: FirstDayStep[];
  weightDetail: string;
  onLogWeight: () => void;
  /** Optional: the Coach step itself counts when a message is sent, not on this tap. */
  onAskCoach?: () => void;
  className?: string;
}) {
  const done = steps.filter((step) => step.done).length;
  const isDone = (id: FirstDayStep["id"]) => steps.find((step) => step.id === id)?.done ?? false;
  const rows = [
    {
      id: "meal" as const,
      title: "Log a meal",
      detail: "Any meal counts",
      action: <Link href="/app/log" className={SMALL_LINK}>Log meal</Link>,
    },
    {
      id: "weight" as const,
      title: "Log today's weight",
      detail: weightDetail,
      action: (
        <button type="button" onClick={onLogWeight} aria-haspopup="dialog" className={SMALL_LINK}>
          Log weight
        </button>
      ),
    },
    {
      id: "coach" as const,
      title: "Ask Coach one question",
      detail: "Send one message. Coach knows your plan",
      action: (
        <Link href="/app/coach" onClick={onAskCoach} className={SMALL_LINK}>
          Ask Coach
        </Link>
      ),
    },
  ];

  return (
    <section aria-labelledby="first-day-heading" className={cn("min-w-0", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="first-day-heading" className="type-eyebrow text-primary-700">
          Your first day
        </h2>
        <p className="text-[13px] text-ink-muted">{done} of 3 done</p>
      </div>
      <ol className="divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
        {rows.map((row, index) => {
          const complete = isDone(row.id);
          return (
            <li key={row.id} className="flex items-center gap-3 px-4 py-3.5">
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-bold",
                  complete ? "bg-primary-700 text-white" : "text-ink-muted ring-2 ring-inset ring-hairline-strong",
                )}
              >
                {complete ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("text-[15px] font-semibold leading-snug text-ink", complete && "text-ink-muted line-through")}>
                  {row.title}
                  {complete && <span className="sr-only"> (done)</span>}
                </p>
                <p className="text-[13px] leading-snug text-ink-muted">{row.detail}</p>
              </div>
              {!complete && <div className="shrink-0">{row.action}</div>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
