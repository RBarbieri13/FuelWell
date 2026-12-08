"use client";

import { ArrowRight, Pencil, ShieldCheck, Trash2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CoachConfirmSubject } from "@/lib/coach/types";
import { cn } from "@/lib/utils/cn";
import type { CoachCardAction } from "./contract";

export type ConfirmDay = {
  totals: { calories: number };
  targets: { calories: number };
  /** Today's meals, to name a meal and read its values when the card carries no subject. */
  meals?: Array<{ id: string; name: string; mealType: string; items: Array<{ calories: number; protein: number; carbs: number; fat: number }> }>;
};

export type ConfirmCardProps = {
  toolName: string;
  input: unknown;
  prompt: string;
  token: string;
  onAction: (action: CoachCardAction) => void;
  subject?: CoachConfirmSubject;
  day?: ConfirmDay;
  className?: string;
  /** The earlier change this one replaced, so the member knows that one is gone. */
  replaces?: string;
};

const MACROS = [
  { key: "calories", input: "kcal", label: "Calories", unit: "kcal", color: "var(--color-primary-500)" },
  { key: "protein", input: "protein", label: "Protein", unit: "g", color: "var(--color-macro-protein)" },
  { key: "carbs", input: "carbs", label: "Carbs", unit: "g", color: "var(--color-macro-carbs)" },
  { key: "fat", input: "fat", label: "Fat", unit: "g", color: "var(--color-macro-fat)" },
] as const;

const FIELD_LABEL: Record<string, string> = {
  meal_id: "Meal",
  meal_slot: "Meal",
  slot: "Meal",
  name: "Name",
  kcal: "Calories",
  calories: "Calories",
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
  macros_source: "Numbers from",
  food_id: "Food",
  portion: "Portion",
  workout_id: "Workout",
  item: "Item",
  quantity: "Quantity",
  items: "Items",
};

const SOURCE_LABEL: Record<string, string> = {
  user_stated: "Your numbers",
  description_estimate: "Estimate from your words",
  photo_estimate: "Photo estimate",
  generated_estimate: "Estimate",
  database: "Food database",
};

const humanize = (key: string) => {
  const words = key.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** Meal items arrive as objects; without this they print as "[object Object]". */
function describeListEntry(entry: unknown): string {
  if (!entry || typeof entry !== "object") return String(entry);
  const named = (entry as { name?: unknown }).name;
  return typeof named === "string" && named ? named : JSON.stringify(entry);
}

type Field = { key: string; label: string; value: string };

/** Every field the user is approving, in words. Nested objects such as `patch` flatten in. */
function summarizeInput(input: unknown, skip: Set<string>): Field[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) return [];
  return Object.entries(input).flatMap(([key, value]): Field[] => {
    if (value === undefined || value === null || skip.has(key)) return [];
    if (Array.isArray(value)) {
      return [{ key, label: FIELD_LABEL[key] ?? humanize(key), value: value.map(describeListEntry).join(", ") || "(empty list)" }];
    }
    if (typeof value === "object") return summarizeInput(value, skip);
    const text = key === "macros_source" ? SOURCE_LABEL[String(value)] ?? String(value) : String(value);
    const unit = key === "kcal" ? " kcal" : ["protein", "carbs", "fat"].includes(key) ? " g" : "";
    return [{ key, label: FIELD_LABEL[key] ?? humanize(key), value: `${text}${unit}` }];
  });
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString();

function subjectFromDay(input: Record<string, unknown>, day?: ConfirmDay): CoachConfirmSubject | undefined {
  const id = typeof input.meal_id === "string" ? input.meal_id : null;
  const meal = id ? day?.meals?.find((m) => m.id === id) : undefined;
  if (!meal) return undefined;
  const before = meal.items.reduce(
    (sum, item) => ({
      calories: sum.calories + item.calories,
      protein: sum.protein + item.protein,
      carbs: sum.carbs + item.carbs,
      fat: sum.fat + item.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
  return { kind: "meal", name: meal.name, slot: meal.mealType, before };
}

function macroSourceTitle(source: unknown) {
  if (source === "user_stated") return "your numbers";
  if (source === "photo_estimate") return "the photo estimate";
  return "these numbers";
}

/**
 * The gate in front of every Coach tool call that changes data (COA-06). It names the record
 * and shows each value going from old to new where it knows them, and lists every other field
 * the user approves in words. The coral edge means needs-your-OK.
 */
export function ConfirmCard({ toolName, input, prompt, token, onAction, subject, day, className, replaces }: ConfirmCardProps) {
  const actionLabel = toolName.replaceAll("_", " ");
  const args = input && typeof input === "object" && !Array.isArray(input) ? (input as Record<string, unknown>) : {};
  const patch = args.patch && typeof args.patch === "object" ? (args.patch as Record<string, unknown>) : {};
  const known =
    subject ?? (toolName === "edit_meal" || toolName === "delete_meal" ? subjectFromDay(args, day) : undefined);
  const before = known?.before;

  const diff =
    toolName === "edit_meal" && before
      ? MACROS.filter((m) => typeof patch[m.input] === "number").map((m) => ({
          ...m,
          was: before[m.key],
          now: patch[m.input] as number,
        }))
      : [];
  const skip = new Set<string>([...diff.map((d) => d.input), ...(known ? ["meal_id", "workout_id"] : [])]);
  const details = summarizeInput(input, skip);

  const slot = known?.slot ?? (typeof patch.meal_slot === "string" ? patch.meal_slot : undefined);
  const destructive = toolName.startsWith("delete_") || toolName === "clear_grocery_list";
  const Icon: LucideIcon = destructive
    ? Trash2
    : toolName.startsWith("edit_") || toolName.startsWith("update_")
      ? Pencil
      : ShieldCheck;
  const title = diff.length > 0 ? `Update ${slot ?? "this meal"} to ${macroSourceTitle(args.macros_source)}?` : prompt;
  const meta = known ? [known.name, slot].filter(Boolean).join(" · ") : null;
  const yesLabel =
    diff.length > 0 && slot
      ? `Yes, update ${slot}`
      : toolName === "delete_meal" || toolName === "delete_workout"
        ? "Yes, remove it"
        : "Yes, do it";

  const kcalChange = diff.find((d) => d.key === "calories");
  const todayAfter =
    kcalChange && day ? Math.max(0, Math.round(day.totals.calories - kcalChange.was + kcalChange.now)) : null;

  return (
    <div
      role="group"
      aria-label={`Confirmation required: ${actionLabel}`}
      data-own-edge
      // The card keeps to the room it is given and scrolls what it says, so Yes and Cancel
      // always stay on screen.
      className={cn(
        "relative flex max-h-[max(12rem,min(calc(72vh-18rem),calc(100vh-31rem)))] max-w-full flex-col overflow-hidden rounded-card border border-accent-200 bg-surface shadow-e2",
        className,
      )}
    >
      <div
        role="region"
        aria-label={`What ${actionLabel} will change`}
        tabIndex={0}
        className="min-h-0 overflow-y-auto px-3.5 pt-3.5 pb-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-600"
      >
        <div className="flex items-start gap-2.5">
          <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-50 text-accent-700">
            <Icon className="size-4" strokeWidth={2} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="type-eyebrow text-accent-700">Needs your OK</p>
            <p className="type-card-title mt-1 text-[17px] text-ink [overflow-wrap:anywhere]">{title}</p>
            {meta && <p className="type-meta mt-1 text-ink-muted">{meta}</p>}
            {replaces && (
              <p className="type-meta mt-1 text-ink-muted [overflow-wrap:anywhere]">
                Replaces the earlier change: {replaces}
              </p>
            )}
          </div>
        </div>

        {diff.length > 0 && (
          <dl className="mt-3 divide-y divide-hairline-soft overflow-hidden rounded-inner bg-page">
            {diff.map((row) => (
              <div key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-baseline gap-2 px-3 py-2.5">
                <dt className="flex min-w-0 items-center gap-2 text-[13px] font-semibold text-ink">
                  <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
                  {row.label}
                </dt>
                <dd className="text-[13px] text-ink-muted line-through decoration-ink-subtle">
                  <span className="sr-only">was </span>
                  {fmt(row.was)}
                </dd>
                <ArrowRight aria-hidden="true" className="size-3.5 self-center text-ink" strokeWidth={2} />
                <dd className="whitespace-nowrap">
                  <span className="sr-only">now </span>
                  <span className="type-figure text-[19px] text-ink">{fmt(row.now)}</span>
                  <span className="ml-0.5 text-xs text-ink-muted">{row.unit}</span>
                </dd>
              </div>
            ))}
          </dl>
        )}

        {details.length > 0 && (
          <dl className="mt-2.5 divide-y divide-hairline-soft overflow-hidden rounded-inner bg-page">
            {details.map((detail) => (
              <div key={detail.key} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] items-baseline gap-3 px-3 py-2">
                <dt className="min-w-0 truncate text-xs font-semibold text-ink-muted">{detail.label}</dt>
                <dd className="min-w-0 break-words text-[13px] font-semibold text-ink">{detail.value}</dd>
              </div>
            ))}
          </dl>
        )}

        {todayAfter !== null && day && (
          <p className="type-meta mt-2.5 text-ink-muted">
            Today after this · <b className="font-bold text-ink">{todayAfter.toLocaleString()}</b> of{" "}
            {Math.round(day.targets.calories).toLocaleString()} kcal
          </p>
        )}
      </div>

      <div className="shrink-0 border-t border-hairline-soft px-3.5 pt-3 pb-3.5">
        <div className="fw-artifact-actions grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="primary"
            aria-label={`${yesLabel}, confirm ${actionLabel}`}
            onClick={() => onAction({ kind: "confirm_tool", name: toolName, input, token })}
            className="w-full px-3"
          >
            {yesLabel}
          </Button>
          <Button
            type="button"
            variant="secondary"
            aria-label="Dismiss this change"
            onClick={() => onAction({ kind: "cancel_confirm", name: toolName, input, token })}
            className="w-full"
          >
            Dismiss
          </Button>
        </div>
      </div>
    </div>
  );
}
