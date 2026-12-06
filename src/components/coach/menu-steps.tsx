import { Check } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type MenuStage = "snap" | "read" | "rank" | "ranked";

const STEPS = [
  { key: "snap", label: "Snap" },
  { key: "read", label: "Read" },
  { key: "rank", label: "Ranked" },
] as const;

const ORDER: MenuStage[] = ["snap", "read", "rank", "ranked"];

/** COA-04: where a menu photo is, from the snap to Coach's ranked picks. */
export function MenuSteps({ stage, className }: { stage: MenuStage; className?: string }) {
  const at = ORDER.indexOf(stage);
  return (
    <ol aria-label="Menu review steps" className={cn("flex min-w-0 items-center gap-2 max-[359px]:gap-1.5", className)}>
      {STEPS.map((step, index) => {
        const state = index < at ? "done" : index === at ? "current" : "next";
        return (
          <li key={step.key} className="contents">
            {index > 0 && <span aria-hidden="true" className="h-px min-w-2 flex-1 bg-hairline-strong" />}
            <span
              aria-current={state === "current" ? "step" : undefined}
              className={cn(
                "relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold max-[359px]:gap-1 max-[359px]:px-2.5",
                state === "current" ? "bg-ink text-white" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong",
              )}
            >
              {state === "done" ? <Check className="size-4" strokeWidth={2.4} aria-hidden="true" /> : <span>{index + 1}</span>}
              {step.label}
              {state === "done" && <span className="sr-only"> done</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
