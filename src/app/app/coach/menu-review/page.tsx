"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Camera, Check, ChevronLeft, ImageIcon, MessageSquare, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ProgressMeter } from "@/components/ui/progress-meter";
import { MenuSaveSheet, type MenuSaveOption } from "@/components/coach/menu-save-action";
import { CoachReceipt } from "@/components/coach/artifacts/card-family";
import { handOffFiles } from "@/lib/coach/attachment-handoff";
import { formatMealType, type MealType } from "@/lib/fuelwell-data";
import { useDayBudget } from "@/lib/use-day-log";
import { cn } from "@/lib/utils/cn";

/**
 * A worked example of what Coach returns for a menu photo. The dishes are an example menu; the
 * room they are ranked against is the member's real calories left today.
 */
const EXAMPLE_MENU: Array<MenuSaveOption & { detail: string; check: string; askFirst?: boolean }> = [
  {
    name: "Grilled chicken bowl",
    detail: "High protein, steady carbs, easy to adjust.",
    calories: 610,
    protein: 48,
    carbs: 58,
    fat: 18,
    check: "Likely",
    sourceNote: "Menu estimate. Check sauces and portion before you save.",
  },
  {
    name: "Salmon salad with rice",
    detail: "Lighter finish, better fats.",
    calories: 540,
    protein: 39,
    carbs: 42,
    fat: 22,
    check: "Check rice",
    sourceNote: "Rice amount and dressing can move calories quickly.",
  },
  {
    name: "Burger with fries",
    detail: "Toppings and fries size change it a lot.",
    calories: 920,
    protein: 36,
    carbs: 82,
    fat: 46,
    check: "Ask first",
    askFirst: true,
    sourceNote: "Toppings, fries size and sauce need confirming before you save.",
  },
];

const RANK_PROMPT = "Rank what on this menu fits what I have left today.";

function mealForHour(hour: number): MealType {
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  return "dinner";
}

export default function MenuReviewPage() {
  const router = useRouter();
  const { context, loaded } = useDayBudget();
  const [saving, setSaving] = useState<number | null>(null);
  const [saved, setSaved] = useState<{ name: string; meal: MealType } | null>(null);
  const [defaultMeal] = useState<MealType>(() => mealForHour(new Date().getHours()));
  const left = loaded ? Math.max(0, Math.round(context.remaining.calories)) : null;

  function snap(files: FileList | null) {
    if (!files?.length) return;
    handOffFiles(Array.from(files), RANK_PROMPT);
    router.push("/app/coach");
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-2 pb-8 md:px-9 md:py-8">
      <Link
        href="/app/coach"
        className="fw-press -ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
      >
        <ChevronLeft className="size-4" strokeWidth={2.2} aria-hidden="true" />
        Coach
      </Link>
      <h1 className="mt-1 type-display text-ink">Menu review</h1>

      <ol aria-label="Steps" className="mt-4 flex items-center gap-2">
        <Step n={1} label="Snap" state="current" />
        <span aria-hidden="true" className="h-px flex-1 bg-hairline-strong" />
        <Step n={2} label="Rank" state="next" />
        <span aria-hidden="true" className="h-px flex-1 bg-hairline-strong" />
        <Step n={3} label="Save" state="next" />
      </ol>

      <section aria-labelledby="menu-snap-title" className="mt-4 rounded-card border border-hairline bg-surface p-4 shadow-e2">
        <h2 id="menu-snap-title" className="type-card-title text-[19px] text-ink">
          Snap the menu
        </h2>
        <p className="mt-1 text-sm leading-normal text-ink-muted">
          Coach reads the dishes and ranks them for {left !== null ? `the ${left.toLocaleString()} kcal you have left` : "what you have left"} today.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <PickTile icon={Camera} label="Camera" capture onFiles={snap} />
          <PickTile icon={ImageIcon} label="Photos" onFiles={snap} />
        </div>
      </section>

      {saved && (
        <div className="mt-4" role="status">
          <CoachReceipt
            title={`Saved to ${formatMealType(saved.meal).toLowerCase()}`}
            detail={saved.name}
            action={
              <Link href="/app/log" className="fw-press inline-flex min-h-11 items-center rounded-full px-2.5 text-[13px] font-bold text-primary-700 hover:bg-primary-50">
                Open Log
              </Link>
            }
          />
        </div>
      )}

      <section aria-labelledby="menu-example-title" className="mt-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="menu-example-title" className="type-eyebrow text-primary-700">
            How picks come back
          </h2>
          <Badge variant="neutral" size="sm">
            Example menu
          </Badge>
        </div>
        <ol className="mt-2 space-y-3">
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
                {dish.askFirst ? (
                  <Link
                    href={`/app/coach?prompt=${encodeURIComponent(`Before I order the ${dish.name.toLowerCase()}, which sides and toppings keep it inside what I have left?`)}`}
                    className="fw-press mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-surface text-[15px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
                  >
                    <MessageSquare className="size-4" strokeWidth={2} aria-hidden="true" />
                    Ask about sides
                  </Link>
                ) : (
                  <Button className="mt-3 w-full" variant={best ? "primary" : "secondary"} onClick={() => setSaving(index)}>
                    <Plus className="size-4" strokeWidth={2.4} aria-hidden="true" />
                    {best ? `Save to ${formatMealType(defaultMeal).toLowerCase()}` : "Save"}
                  </Button>
                )}
              </li>
            );
          })}
        </ol>
      </section>

      {saving !== null && (
        <MenuSaveSheet
          key={saving}
          option={EXAMPLE_MENU[saving]}
          open
          defaultMeal={defaultMeal}
          onOpenChange={(open) => {
            if (!open) setSaving(null);
          }}
          onSaved={(meal) => setSaved({ name: EXAMPLE_MENU[saving].name, meal })}
        />
      )}
    </div>
  );
}

function Step({ n, label, state }: { n: number; label: string; state: "done" | "current" | "next" }) {
  return (
    <li
      aria-current={state === "current" ? "step" : undefined}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold",
        state === "current" ? "bg-ink text-white" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong",
      )}
    >
      {state === "done" ? <Check className="size-4" strokeWidth={2.4} aria-hidden="true" /> : <span>{n}</span>}
      {label}
    </li>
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
