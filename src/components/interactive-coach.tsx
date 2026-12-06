"use client";

import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils/cn";

type Prompt = {
  question: string;
  answer: string;
  tag: string;
};

const PROMPTS: Prompt[] = [
  {
    tag: "Dining out",
    question: "I’m at a Mexican restaurant. What should I order?",
    answer:
      "Grilled chicken fajitas with extra veggies. Skip the sour cream, keep the guac — it’s healthy fat. Ask for corn tortillas instead of flour, and double the protein if you can.",
  },
  {
    tag: "Overate",
    question: "I went over my calories yesterday. Should I eat less today?",
    answer:
      "No need to punish yourself. One day doesn’t define your progress. Stick to your normal plan today and focus on hydration, sleep, and your next training session.",
  },
  {
    tag: "Short workout",
    question: "I only have 20 minutes to work out. Is it even worth it?",
    answer:
      "Absolutely. Here’s a quick full-body circuit with no equipment: 5 rounds of 10 goblet squats, 8 push-ups, 10 walking lunges, and 30s plank. 20 focused minutes beats skipping entirely.",
  },
  {
    tag: "Weight weirdness",
    question: "Why did my weight go up even though I’ve been eating well?",
    answer:
      "Daily weight fluctuates from water retention, sodium, sleep, stress, and monthly cycles. Your 7-day moving average is still trending down — that’s the number that actually matters.",
  },
  {
    tag: "Recipe rut",
    question: "I’m bored with my meals. Can you mix it up?",
    answer:
      "Let’s refresh your rotation. Here are 3 new recipes that fit your macros and budget with prep time under 30 minutes: Thai Basil Chicken, Sheet-Pan Salmon + Sweet Potato, and Greek Turkey Bowls.",
  },
];

type Message =
  | { role: "user"; content: string; id: number }
  | { role: "ai"; content: string; id: number; typed: string };

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function InteractiveCoach() {
  const [activePromptIdx, setActivePromptIdx] = useState(0);
  const [messages, setMessages] = useState<Message[]>(() => buildPromptMessages(0));
  const [isTyping, setIsTyping] = useState(true);

  function handleAsk(idx: number) {
    if (isTyping) return;
    const prompt = PROMPTS[idx];
    setActivePromptIdx(idx);
    setMessages((prev) => {
      const nextID = prev.reduce((maxID, message) => Math.max(maxID, message.id), 0) + 1;
      return [
        ...prev.slice(-3),
        { role: "user", content: prompt.question, id: nextID },
        { role: "ai", content: prompt.answer, id: nextID + 1, typed: "" },
      ];
    });
    setIsTyping(true);
  }

  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.role !== "ai") return;
    if (last.typed === last.content) return;

    const nextLen = prefersReducedMotion() ? last.content.length : Math.min(last.content.length, last.typed.length + 2);
    const timeout = setTimeout(() => {
      setMessages((prev) => {
        const copy = [...prev];
        const idx = copy.length - 1;
        const target = copy[idx];
        if (target.role === "ai") {
          copy[idx] = { ...target, typed: target.content.slice(0, nextLen) };
        }
        return copy;
      });
      if (nextLen === last.content.length) {
        setIsTyping(false);
      }
    }, 14);
    return () => clearTimeout(timeout);
  }, [messages]);

  return (
    <div className="grid items-stretch gap-5 lg:grid-cols-[1fr_1.3fr] lg:gap-6">
      <div className="flex flex-col">
        <p className="type-eyebrow text-primary-700">Try the coach</p>
        <h3 className="mt-3 font-heading text-[24px] font-medium leading-tight text-ink sm:text-[28px]">
          Ask FuelWell anything.
        </h3>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-muted sm:text-base">
          Tap any question below and watch the coach respond the same way it
          would inside the app. No judgment, no textbook answers.
        </p>

        <div className="mt-5 flex-1 space-y-2.5">
          {PROMPTS.map((p, i) => {
            const active = activePromptIdx === i;
            return (
              <button
                key={p.question}
                type="button"
                onClick={() => handleAsk(i)}
                disabled={isTyping}
                aria-pressed={active}
                className={cn(
                  "fw-press w-full rounded-card px-4 py-3.5 text-left ring-1 ring-inset transition-colors",
                  "disabled:cursor-not-allowed",
                  active
                    ? "bg-mint-block ring-mint-line"
                    : "bg-surface ring-hairline hover:bg-primary-50 disabled:opacity-60"
                )}
              >
                <span className="flex items-center gap-2">
                  <span className="text-xs font-bold text-primary-700">{p.tag}</span>
                  {active && !isTyping && <span className="text-xs text-ink-muted">Asked</span>}
                </span>
                <span className="mt-1 block text-[15px] font-semibold leading-snug text-ink">{p.question}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex min-h-[480px] flex-col overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 sm:min-h-[560px]">
        <div className="flex items-center justify-between gap-3 border-b border-hairline-soft px-5 py-4">
          <p className="text-base font-bold text-ink">Coach</p>
          <span className="rounded-full bg-lemon-50 px-2.5 py-1 text-xs font-bold text-lemon-700">Sample answers</span>
        </div>

        <div className="flex-1 space-y-3 bg-page px-4 py-5 sm:px-5" aria-live="polite">
          {messages.map((msg) => (
            <div key={msg.id} className={cn("flex", msg.role === "user" ? "justify-end" : "justify-start")}>
              <p
                className={cn(
                  "max-w-[85%] rounded-card px-3.5 py-2.5 text-[15px] leading-[1.5] [overflow-wrap:anywhere]",
                  msg.role === "user"
                    ? "rounded-br-tail bg-primary-700 text-white"
                    : "rounded-bl-tail border border-hairline bg-surface text-ink"
                )}
              >
                {msg.role === "ai" && <span className="sr-only">Coach: </span>}
                {msg.role === "user" ? msg.content : msg.typed}
              </p>
            </div>
          ))}
        </div>

        <div className="border-t border-hairline-soft px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2 rounded-full bg-surface py-1.5 pl-4 pr-1.5 ring-1 ring-inset ring-hairline-strong">
            <span className="flex-1 text-sm text-ink-muted">Tap a question to ask...</span>
            <span
              aria-hidden="true"
              className="flex size-9 items-center justify-center rounded-full bg-primary-700 text-white opacity-60"
            >
              <ArrowUp className="h-4 w-4" strokeWidth={2.4} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function buildPromptMessages(idx: number): Message[] {
  const prompt = PROMPTS[idx];
  return [
    { role: "user", content: prompt.question, id: 1 },
    { role: "ai", content: prompt.answer, id: 2, typed: "" },
  ];
}
