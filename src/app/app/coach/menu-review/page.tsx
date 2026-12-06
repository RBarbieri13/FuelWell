"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Camera, ChevronLeft, ImageIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { MenuSteps } from "@/components/coach/menu-steps";
import { handOffFiles } from "@/lib/coach/attachment-handoff";
import { useDayBudget } from "@/lib/use-day-log";
import { cn } from "@/lib/utils/cn";

/**
 * A worked example of what Coach returns for a menu photo. The dishes are an example menu; the
 * room they are ranked against is the member's real calories left today. Nothing here can be saved.
 */
const EXAMPLE_MENU: Array<{ name: string; detail: string; calories: number; protein: number; check: string; askFirst?: boolean }> = [
  {
    name: "Grilled chicken bowl",
    detail: "High protein, steady carbs, easy to adjust.",
    calories: 610,
    protein: 48,
    check: "Likely",
  },
  {
    name: "Salmon salad with rice",
    detail: "Lighter finish, better fats.",
    calories: 540,
    protein: 39,
    check: "Check rice",
  },
  {
    name: "Burger with fries",
    detail: "Toppings and fries size change it a lot.",
    calories: 920,
    protein: 36,
    check: "Ask first",
    askFirst: true,
  },
];

const RANK_PROMPT = "Rank what on this menu fits what I have left today.";

export default function MenuReviewPage() {
  const router = useRouter();
  const { context, loaded } = useDayBudget();
  const [reading, setReading] = useState(false);
  const left = loaded ? Math.max(0, Math.round(context.remaining.calories)) : null;

  function snap(files: FileList | null) {
    if (!files?.length) return;
    setReading(true);
    handOffFiles(Array.from(files), RANK_PROMPT, { send: true });
    router.push("/app/coach");
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-2 pb-8 md:px-9 md:py-8 lg:max-w-5xl">
      <Link
        href="/app/coach"
        className="fw-press -ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
      >
        <ChevronLeft className="size-4" strokeWidth={2.2} aria-hidden="true" />
        Coach
      </Link>
      <h1 className="mt-1 type-display text-ink">Menu review</h1>

      <MenuSteps stage={reading ? "read" : "snap"} className="mt-4 lg:max-w-xl" />

      <div className="lg:mt-2 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">

        <section aria-labelledby="menu-snap-title" className="mt-4 rounded-card border border-hairline bg-surface p-4 shadow-e2">
          <h2 id="menu-snap-title" className="type-card-title text-[19px] text-ink">
            Snap the menu
          </h2>
          <p className="mt-1 text-sm leading-normal text-ink-muted">
            Coach reads the dishes and ranks them for {left !== null ? `the ${left.toLocaleString()} kcal you have left` : "what you have left"} today.
            Your photo opens in Coach and is sent straight away.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <PickTile icon={Camera} label="Camera" capture onFiles={snap} />
            <PickTile icon={ImageIcon} label="Photos" onFiles={snap} />
          </div>
        </section>

        <section aria-labelledby="menu-example-title" className="mt-6 lg:mt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="menu-example-title" className="type-eyebrow text-primary-700">
              Example: how picks come back
            </h2>
            <Badge variant="neutral" size="sm">
              Example menu
            </Badge>
          </div>
          <p className="mt-1 text-sm leading-normal text-ink-muted">
            These dishes are made up to show the layout. Nothing here is saved to your log.
          </p>
          <ol className="mt-3 space-y-3">
            {EXAMPLE_MENU.map((dish, index) => {
              const best = index === 0;
              const share = left ? Math.round((dish.calories / Math.max(left, 1)) * 100) : null;
              return (
                <li
                  key={dish.name}
                  className={cn(
                    "rounded-card border p-4",
                    best ? "border-mint-line bg-mint-block" : "border-hairline bg-surface shadow-e2",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold",
                        best ? "bg-primary-700 text-white" : "bg-page text-ink-muted",
                      )}
                    >
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="type-card-title text-[19px] text-ink">
                          <span className="sr-only">Rank {index + 1}: </span>
                          {dish.name}
                        </h3>
                        <p className="shrink-0">
                          <span className="type-figure text-[22px] text-ink">{dish.calories}</span>{" "}
                          <span className="text-xs text-ink-muted">kcal</span>
                        </p>
                      </div>
                      <p className="mt-0.5 text-sm leading-normal text-ink-muted">{dish.detail}</p>
                    </div>
                  </div>
                  {left !== null && (
                    <ProgressMeter
                      className="mt-3"
                      size="sm"
                      value={dish.calories}
                      target={Math.max(left, 1)}
                      color="var(--color-macro-calories)"
                      label={`${dish.name}: ${dish.calories} of ${left} kcal left`}
                    />
                  )}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <p className={cn("text-[13px]", share !== null && share > 100 ? "font-bold text-rose-700" : "text-ink-muted")}>
                      {share === null ? "Loading your day" : share > 100 ? `Over the ${left?.toLocaleString()} kcal left` : `${share}% of the ${left?.toLocaleString()} kcal left`}
                    </p>
                    <span className="flex gap-1.5">
                      <Badge variant="info" size="md">
                        {dish.protein}g P
                      </Badge>
                      <Badge variant={dish.askFirst ? "alert" : "neutral"} size="md" className={dish.askFirst ? undefined : "bg-surface ring-1 ring-inset ring-hairline-strong"}>
                        {dish.check}
                      </Badge>
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </div>
  );
}

function PickTile({
  icon: Icon,
  label,
  capture,
  onFiles,
}: {
  icon: typeof Camera;
  label: string;
  capture?: boolean;
  onFiles: (files: FileList | null) => void;
}) {
  return (
    <label className="fw-press flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-full bg-surface text-[15px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50 has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-primary-600">
      <Icon className="size-5" strokeWidth={2} aria-hidden="true" />
      {label}
      <input
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        {...(capture ? { capture: "environment" as const } : {})}
        className="sr-only"
        aria-label={capture ? "Take a photo of the menu" : "Choose a menu photo"}
        onChange={(event) => {
          onFiles(event.target.files);
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}
