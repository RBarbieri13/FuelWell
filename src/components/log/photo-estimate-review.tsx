"use client";

import { useRef, useState } from "react";
import { AlertCircle, Camera, Check, CircleAlert, MessageSquare, Pencil, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FOOD_DATABASE, type FoodItem } from "@/lib/food-database";
import { readDescription, type PhotoEstimateCandidate, type PhotoEstimateResult } from "@/lib/food/describe-meal";
import {
  cleanServingLabel,
  portionTotals,
  shortServingLabel,
  standardServing,
  trayItemFromFood,
  type TrayItem,
} from "@/lib/log/meal-tray";
import type { MacroTotals } from "@/lib/fuelwell-data";
import { cn } from "@/lib/utils/cn";

const BY_ID = new Map(FOOD_DATABASE.map((food) => [food.id, food]));

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

type Row = {
  key: string;
  candidate: PhotoEstimateCandidate;
  food: FoodItem | undefined;
  checked: boolean;
  /** Serving amount in grams for database foods; the candidate's own portion otherwise. */
  amount: number;
};

function rowTotals(row: Row): MacroTotals {
  return row.food ? portionTotals(row.food, row.amount) : row.candidate.totals;
}

function toRows(candidates: PhotoEstimateCandidate[]): Row[] {
  return candidates.map((candidate, index) => {
    const food = candidate.foodId ? BY_ID.get(candidate.foodId) : undefined;
    return {
      key: `${candidate.name}-${index}`,
      candidate,
      food,
      checked: true,
      amount: food ? standardServing(food).amount : 0,
    };
  });
}

/**
 * Photo and description review (LOG-06): found foods as checked rows with portion chips, the words
 * that matched nothing with a Search button, and one button that adds the checked rows to the meal.
 * Nothing is saved from here; the rows go to the tray, where the meal is logged.
 */
export function PhotoEstimateReview({
  mealWord,
  leftBefore,
  onAddItems,
  onSearch,
}: {
  mealWord: string;
  /** What is left today after the current meal, or null until the plan loads. */
  leftBefore: { calories: number; protein: number } | null;
  onAddItems: (items: TrayItem[]) => void;
  onSearch: (text: string) => void;
}) {
  const requestKey = useRef<string | null>(null);
  const [description, setDescription] = useState("");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ data: PhotoEstimateResult; description: string; hadPhoto: boolean } | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [added, setAdded] = useState("");
  const [nothing, setNothing] = useState(false);

  async function handleFile(file?: File) {
    if (!file) return;
    setError("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError("Use a JPG, PNG, or WebP meal photo.");
      return;
    }
    requestKey.current = null;
    setImageDataUrl(await readFileAsDataUrl(file));
  }

  const ready = Boolean(imageDataUrl) || description.trim().length >= 2;

  async function estimate() {
    const text = description.trim();
    setLoading(true);
    setError("");
    setAdded("");
    setNothing(false);
    setResult(null);
    try {
      const res = await fetch("/api/food/photo-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "idempotency-key": requestKey.current ??= crypto.randomUUID() },
        body: JSON.stringify({ ...(imageDataUrl ? { imageDataUrl } : {}), description: text || undefined }),
      });
      const data = (await res.json()) as PhotoEstimateResult | { error?: string };
      // Only a photo the model actually analyzed keeps its key; any other answer makes the next tap a new attempt.
      if (!res.ok || !("enabled" in data) || data.enabled !== true) requestKey.current = null;
      if (!res.ok || !("candidates" in data)) {
        setError(("error" in data && data.error) || "Photo estimate failed.");
        return;
      }
      const unmatched = data.unmatched ?? (text ? readDescription(text).unmatched : []);
      // Nothing found and nothing left over: stay on the form so the next try is one tap away.
      if (data.candidates.length === 0 && unmatched.length === 0) {
        setNothing(true);
        return;
      }
      setResult({ data: { ...data, unmatched }, description: text, hadPhoto: Boolean(imageDataUrl) });
      setRows(toRows(data.candidates));
    } catch {
      setError("Photo estimate is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }

  if (!result) {
    return (
      <section aria-label="Photo or description" className="space-y-3">
        {added && (
          <p role="status" className="flex items-center gap-2 rounded-card border border-hairline bg-surface px-4 py-3 text-sm font-semibold text-ink shadow-e2">
            <Check className="size-4 shrink-0 text-primary-700" strokeWidth={2.4} aria-hidden="true" />
            {added}
          </p>
        )}
        <div className="flex flex-col items-center gap-2.5 rounded-card border-[1.5px] border-dashed border-primary-200 bg-surface px-5 py-6 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline">
            <Camera aria-hidden="true" className="size-[22px]" strokeWidth={2} />
          </span>
          <h2 className="type-card-title text-[20px] text-ink">Photo or description</h2>
          <p className="max-w-sm text-sm leading-normal text-ink-muted">
            Add a meal photo, describe what you ate, or both. You check every food before it is added.
          </p>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="Meal photo"
            onChange={(event) => void handleFile(event.target.files?.[0])}
            className="mt-1.5 block w-full max-w-md cursor-pointer rounded-full bg-page py-1.5 pl-1.5 pr-4 text-left text-sm text-ink-muted file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-full file:border-0 file:bg-primary-700 file:px-4 file:text-[13px] file:font-bold file:text-white hover:file:bg-primary-800"
          />
        </div>

        {imageDataUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={imageDataUrl} alt="Selected meal preview" className="max-h-56 w-full rounded-card border border-hairline object-cover" />
        )}

        <textarea
          value={description}
          onChange={(event) => {
            requestKey.current = null;
            setDescription(event.target.value);
          }}
          placeholder="Describe the foods, e.g. chicken, rice, broccoli"
          aria-label="Describe visible foods"
          className="min-h-24 w-full min-w-0 rounded-inner bg-surface px-4 py-3 text-base leading-normal text-ink ring-1 ring-inset ring-hairline-strong transition-shadow placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500"
        />

        <Button
          onClick={estimate}
          loading={loading}
          disabled={!ready}
          aria-describedby={ready ? undefined : "photo-estimate-hint"}
          size="lg"
          className="w-full sm:w-auto"
        >
          <Search className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
          Estimate draft
        </Button>
        {!ready && (
          <p id="photo-estimate-hint" className="text-[13px] leading-5 text-ink-muted">
            {description.trim()
              ? "Add a few more letters, or a photo, to estimate."
              : "Add a photo or describe the food to estimate."}
          </p>
        )}

        {loading && (
          <div className="space-y-2" role="status" aria-label="Building estimate candidates">
            <Skeleton className="h-16 rounded-card" />
            <Skeleton className="h-28 rounded-card" />
          </div>
        )}

        {nothing && (
          <div className="flex items-start gap-3 rounded-card border-[1.5px] border-dashed border-primary-200 p-4 text-sm leading-normal text-ink-muted">
            <CircleAlert className="mt-0.5 size-5 shrink-0" strokeWidth={2} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">No foods found.</p>
              <p>Name the foods in a few words, or search for them.</p>
            </div>
          </div>
        )}

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm leading-5 text-accent-700">
            <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
            {error}
          </p>
        )}
      </section>
    );
  }

  const { data } = result;
  const unmatched = data.unmatched ?? [];
  const fromPhoto = data.enabled && data.candidates.some((candidate) => candidate.source === "vision_model");
  const asked = rows.length + unmatched.length;
  const checked = rows.filter((row) => row.checked);
  const checkedTotals = checked.reduce(
    (sum, row) => {
      const totals = rowTotals(row);
      return { calories: sum.calories + totals.calories, protein: sum.protein + totals.protein };
    },
    { calories: 0, protein: 0 },
  );
  const leaves = leftBefore
    ? {
        calories: Math.max(0, Math.round(leftBefore.calories - checkedTotals.calories)),
        protein: Math.max(0, Math.round(leftBefore.protein - checkedTotals.protein)),
      }
    : null;
  const summaryLine = fromPhoto
    ? "Read from your photo"
    : result.hadPhoto
      ? "Matched from your words · photo not analysed"
      : "Matched from your words · no photo added";

  function update(key: string, patch: Partial<Row>) {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function addChecked() {
    const items: TrayItem[] = checked.map((row) => {
      const source = row.candidate.source === "vision_model" ? "photo_estimate" : "description_estimate";
      if (row.food) {
        const serving = row.food.commonServings.find((option) => option.amount === row.amount) ?? { label: `${row.amount} g`, amount: row.amount };
        return trayItemFromFood(row.food, serving, 1, source);
      }
      return {
        id: `tray-photo-${Math.random().toString(36).slice(2, 8)}`,
        name: row.candidate.name,
        portionLabel: cleanServingLabel(row.candidate.portionLabel),
        amount: 0,
        servings: 1,
        base: row.candidate.totals,
        nutritionSource: source,
      };
    });
    if (items.length === 0) return;
    onAddItems(items);
    setAdded(`${items.length} ${items.length === 1 ? "item" : "items"} added to ${mealWord}.`);
    setResult(null);
    setRows([]);
    setDescription("");
    setImageDataUrl(null);
  }

  return (
    <section aria-label="Check the estimate" className="space-y-3.5">
      <div className="flex items-center gap-3 rounded-card border border-hairline bg-surface p-3 shadow-e2">
        <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-full text-primary-700 ring-1 ring-inset ring-hairline">
          {fromPhoto ? <Camera className="size-[22px]" strokeWidth={2} /> : <MessageSquare className="size-[22px]" strokeWidth={2} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 break-words text-[14px] font-bold leading-snug text-ink">{result.description || "Meal photo"}</p>
          <p className="mt-0.5 text-[13px] text-ink-muted">{summaryLine}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setResult(null);
            setRows([]);
          }}
          aria-label="Edit description"
          className="fw-press inline-flex size-11 shrink-0 items-center justify-center rounded-full text-primary-700 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
        >
          <Pencil className="size-[15px]" strokeWidth={2.2} aria-hidden="true" />
        </button>
      </div>

      <div className="flex items-baseline justify-between gap-3 px-0.5 text-[13px] text-ink-muted">
        <p>
          <b className="font-bold text-ink">
            {rows.length} of {asked}
          </b>{" "}
          found · check each portion
        </p>
        <p className="capitalize">{mealWord}</p>
      </div>

      {asked > 0 && (
        <ul aria-label="Estimated foods" className="overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
          {rows.map((row) => (
            <CandidateRow key={row.key} row={row} onChange={(patch) => update(row.key, patch)} />
          ))}
          {unmatched.map((words) => (
            <li key={words} className="flex items-center gap-3 border-t border-hairline-soft bg-page px-4 py-3 first:border-t-0">
              <CircleAlert className="size-5 shrink-0 text-ink-muted" strokeWidth={2} aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="break-words text-[15px] font-semibold text-ink">“{words}”</p>
                <p className="text-[13px] text-ink-muted">No sure match. Pick the right one.</p>
              </div>
              <button
                type="button"
                onClick={() => onSearch(words)}
                aria-label={`Search for ${words}`}
                className="fw-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-surface px-4 text-[14px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
              >
                <Search className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                Search
              </button>
            </li>
          ))}
        </ul>
      )}

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-hairline bg-surface py-3 pl-4 pr-3 shadow-e2">
          <div className="min-w-0" aria-live="polite">
            <p className="text-[14px] font-bold text-ink">
              {checked.length} {checked.length === 1 ? "item" : "items"} · {checkedTotals.calories.toLocaleString()} kcal
            </p>
            {leaves && (
              <p className="text-[13px] text-ink-muted">
                Leaves {leaves.calories.toLocaleString()} kcal · {leaves.protein}g protein
              </p>
            )}
          </div>
          <Button size="lg" onClick={addChecked} disabled={checked.length === 0}>
            Add to {mealWord}
          </Button>
        </div>
      )}
    </section>
  );
}

function CandidateRow({ row, onChange }: { row: Row; onChange: (patch: Partial<Row>) => void }) {
  const totals = rowTotals(row);
  const { candidate, food } = row;
  const severalMatch = candidate.sourceNote.includes("several foods match");
  const servings = food ? food.commonServings.slice(0, 3) : [];
  return (
    <li className="flex gap-3 border-t border-hairline-soft px-4 py-3.5 first:border-t-0">
      <button
        type="button"
        role="checkbox"
        aria-checked={row.checked}
        aria-label={`Include ${candidate.name}`}
        onClick={() => onChange({ checked: !row.checked })}
        className="fw-press -m-2 flex size-11 shrink-0 items-center justify-center rounded-full"
      >
        <span
          aria-hidden="true"
          className={cn(
            "flex size-6 items-center justify-center rounded-[7px] transition-colors",
            row.checked ? "bg-primary-700 text-white" : "bg-surface ring-2 ring-inset ring-hairline-strong",
          )}
        >
          {row.checked && <Check className="size-3.5" strokeWidth={3} />}
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="break-words text-[16px] font-semibold leading-snug text-ink">{candidate.name}</p>
            <p className="mt-0.5 text-[13px] text-ink-muted">
              {totals.protein}g protein · {totals.carbs}g carbs · {totals.fat}g fat
            </p>
          </div>
          <p className="shrink-0 whitespace-nowrap">
            <span className="type-figure text-[22px] text-ink">{totals.calories}</span>
            <span className="ml-1 text-[13px] text-ink-muted">kcal</span>
          </p>
        </div>
        <p className="mt-2 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-bold text-ink ring-1 ring-inset ring-hairline">
            {candidate.source === "vision_model" ? (
              <Camera className="size-3" strokeWidth={2.2} aria-hidden="true" />
            ) : (
              <MessageSquare className="size-3" strokeWidth={2.2} aria-hidden="true" />
            )}
            {candidate.source === "vision_model" ? "From the photo" : "From your words"}
          </span>
          <span className="rounded-full px-2.5 py-1 text-[12px] font-bold text-ink ring-1 ring-inset ring-hairline">Portion assumed</span>
          {severalMatch && <span className="rounded-full px-2.5 py-1 text-[12px] font-bold text-ink ring-1 ring-inset ring-hairline">One of several matches</span>}
        </p>
        {servings.length > 0 ? (
          <div role="radiogroup" aria-label={`Portion of ${candidate.name}`} className="mt-2.5 flex flex-wrap gap-2">
            {servings.map((option) => (
              <button
                key={option.label}
                type="button"
                role="radio"
                aria-checked={row.amount === option.amount}
                aria-label={cleanServingLabel(option.label)}
                onClick={() => onChange({ amount: option.amount, checked: true })}
                className={cn(
                  "fw-press inline-flex min-h-11 items-center rounded-full px-4 text-[14px] font-bold transition-colors",
                  row.amount === option.amount
                    ? "bg-primary-700 text-white"
                    : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
                )}
              >
                {shortServingLabel(option.label)}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-2 text-[13px] text-ink-muted">{cleanServingLabel(candidate.portionLabel)}</p>
        )}
      </div>
    </li>
  );
}
