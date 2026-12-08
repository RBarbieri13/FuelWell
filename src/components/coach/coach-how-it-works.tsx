"use client";

import { useState } from "react";
import { Info } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";

const STEPS = [
  { title: "You ask", body: "Plain words, a meal photo, or a menu photo." },
  { title: "Coach checks your actual day", body: "It reads today's totals, targets and history, then suggests what fits the gap." },
  { title: "You say yes", body: "Coach changes nothing until you tap Yes. Then the log, groceries and Home update together." },
];

const CAPABILITIES = [
  { title: "Log meals", body: "Text, menus or food photos become logged macros." },
  { title: "Plan workouts", body: "Sessions sized to your recovery and schedule." },
  { title: "Recipes to groceries", body: "Pick a meal and the grocery list updates itself." },
  { title: "Explain your numbers", body: "Honest readouts of targets, trends and trade-offs." },
];

/** F: the explanation the old "How Coach works" toggle gave, now one tap away in the header. */
export function CoachHowItWorks() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="How Coach works"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary-700 hover:bg-primary-50"
      >
        <Info className="size-5" strokeWidth={2} aria-hidden="true" />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="How Coach works" closeLabel="Close how Coach works">
        <ol className="divide-y divide-hairline-soft">
          {STEPS.map((step, index) => (
            <li key={step.title} className="flex gap-3 py-3 first:pt-1">
              <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-[13px] font-bold text-white">
                {index + 1}
              </span>
              <div className="min-w-0">
                <p className="text-[15px] font-semibold leading-snug text-ink">{step.title}</p>
                <p className="mt-0.5 text-sm leading-normal text-ink-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <h3 className="mt-4 type-eyebrow text-primary-700">What it can do</h3>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {CAPABILITIES.map((capability) => (
            <li key={capability.title} className="rounded-inner bg-surface p-3 ring-1 ring-inset ring-hairline">
              <p className="text-sm font-bold text-ink">{capability.title}</p>
              <p className="mt-0.5 text-[13px] leading-normal text-ink-muted">{capability.body}</p>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[13px] leading-normal text-ink-muted">
          Coach gives general nutrition and fitness guidance, not medical advice. For a health concern, talk with a professional.
        </p>
      </Sheet>
    </>
  );
}
