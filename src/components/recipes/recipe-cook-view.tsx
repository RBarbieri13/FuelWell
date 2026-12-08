"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Timer } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { ingredientsForStep, parseStepMinutes, scaledIngredients } from "@/lib/recipe-browse";
import type { Recipe } from "@/lib/recipes-data";

type RunningTimer = { step: number; total: number; endsAt: number | null; left: number };

const clock = (seconds: number) => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

function timeLeft(timer: RunningTimer, now: number) {
  return timer.endsAt === null ? timer.left : Math.max(0, (timer.endsAt - now) / 1000);
}

/**
 * Cook view (RCP-05): one step in large type, the ingredients that step
 * names, a timer read from the step text, and Back and Next in thumb reach.
 * A timer keeps running while you move to the next step.
 */
export function RecipeCookView({ recipe, servings, onClose }: { recipe: Recipe; servings: number; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const [timer, setTimer] = useState<RunningTimer | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const steps = recipe.steps;
  const step = steps[index] ?? "";
  const last = index === steps.length - 1;
  const ingredients = ingredientsForStep(step, scaledIngredients(recipe, servings));
  const minutes = parseStepMinutes(step);
  const running = timer?.endsAt != null;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  const remaining = timer ? timeLeft(timer, now) : 0;
  const done = Boolean(timer) && remaining <= 0;

  const startTimer = () => {
    if (!minutes) return;
    const start = Date.now();
    setNow(start);
    setTimer({ step: index, total: minutes * 60, endsAt: start + minutes * 60_000, left: minutes * 60 });
  };
  const togglePause = () => {
    if (!timer) return;
    const at = Date.now();
    setNow(at);
    setTimer(
      timer.endsAt === null
        ? { ...timer, endsAt: at + timer.left * 1000 }
        : { ...timer, left: timeLeft(timer, at), endsAt: null },
    );
  };

  return (
    <Sheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={recipe.title}
      eyebrow={`Step ${index + 1} of ${steps.length}`}
      closeLabel="Close cook view"
      className="max-h-[92dvh] md:max-h-[88dvh] md:max-w-xl"
      foot={
        <>
          <Button variant="secondary" size="lg" className="shrink-0" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={2.4} />
            Back
          </Button>
          <Button size="lg" className="min-w-0 flex-1" onClick={() => (last ? onClose() : setIndex(index + 1))}>
            {last ? "Done cooking" : "Next step"}
            {!last && <ArrowRight aria-hidden="true" className="size-4" strokeWidth={2.4} />}
          </Button>
        </>
      }
    >
      <div className="flex gap-1" aria-hidden="true">
        {steps.map((_, i) => (
          <span key={i} className={cn("h-[5px] flex-1 rounded-full", i <= index ? "bg-primary-700" : "bg-track")} />
        ))}
      </div>

      <div className="pt-5 pb-2">
        <div className="flex flex-col gap-[18px]" aria-live="polite">
          <p className="sr-only">Step {index + 1}</p>
          <p className="font-heading text-[32px] leading-[1.15] font-[450] break-words text-ink md:text-[40px]">{step}</p>

          {ingredients.length > 0 && (
            <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2">
              <p className="type-eyebrow text-primary-700">For this step</p>
              <ul className="mt-1.5 flex flex-col gap-1">
                {ingredients.map((ingredient) => (
                  <li key={ingredient.item} className="flex items-baseline justify-between gap-3">
                    <span className="type-label min-w-0 break-words text-ink">{ingredient.item}</span>
                    <span className="shrink-0 text-ink-muted">{ingredient.amount}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="mt-[18px] flex flex-col gap-[18px]">
          {timer ? (
            <div className="rounded-card border border-mint-line bg-mint-block p-4" role="timer" aria-label={`Timer from step ${timer.step + 1}`}>
              <p className="type-eyebrow text-primary-700" aria-live="polite">
                {done ? "Time is up" : running ? "Running" : "Paused"}
              </p>
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="font-heading text-[34px] font-medium tabular-nums text-ink">{clock(remaining)}</span>
                {done ? (
                  <Button variant="secondary" size="sm" onClick={() => setTimer(null)}>
                    <Check aria-hidden="true" className="size-4" strokeWidth={2.4} />
                    Clear
                  </Button>
                ) : (
                  <Button variant="secondary" size="sm" onClick={togglePause}>
                    {running ? "Pause" : "Resume"}
                  </Button>
                )}
              </div>
              <p className="type-meta mt-1 text-ink-muted">
                From step {timer.step + 1}, {Math.round(timer.total / 60)} min
              </p>
            </div>
          ) : (
            minutes && (
              <Button variant="secondary" size="lg" className="self-start" onClick={startTimer}>
                <Timer aria-hidden="true" className="size-4" strokeWidth={2.2} />
                Start {minutes} min timer
              </Button>
            )
          )}
          {timer && minutes && timer.step !== index && (
            <Button variant="secondary" className="self-start" onClick={startTimer}>
              <Timer aria-hidden="true" className="size-4" strokeWidth={2.2} />
              Replace with {minutes} min timer
            </Button>
          )}

          {!last && (
            <div className="flex flex-col gap-1">
              <p className="type-eyebrow text-ink-muted">Next</p>
              <p className="text-ink-muted">{steps[index + 1]}</p>
            </div>
          )}
        </div>
      </div>
    </Sheet>
  );
}
