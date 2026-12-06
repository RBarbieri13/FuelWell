"use client";

import { useId, useMemo, useState } from "react";
import { Chip } from "@/components/ui/chip";
import { Ring } from "@/components/ui/ring";
import { cn } from "@/lib/utils/cn";

type Sex = "male" | "female";
type Activity = "sedentary" | "light" | "moderate" | "active" | "veryActive";
type Goal = "cut" | "maintain" | "bulk";

const ACTIVITY_MULTIPLIERS: Record<Activity, { value: number; label: string; sub: string }> = {
  sedentary: { value: 1.2, label: "Sedentary", sub: "Desk job, little exercise" },
  light: { value: 1.375, label: "Light", sub: "1–3 workouts/week" },
  moderate: { value: 1.55, label: "Moderate", sub: "3–5 workouts/week" },
  active: { value: 1.725, label: "Active", sub: "6–7 workouts/week" },
  veryActive: { value: 1.9, label: "Very Active", sub: "Twice-a-day training" },
};

const GOAL_DELTA: Record<Goal, { value: number; label: string; proteinPerLb: number; fatPct: number }> = {
  cut: { value: -500, label: "Cut (lose fat)", proteinPerLb: 1.0, fatPct: 0.25 },
  maintain: { value: 0, label: "Maintain", proteinPerLb: 0.85, fatPct: 0.28 },
  bulk: { value: 300, label: "Bulk (gain muscle)", proteinPerLb: 0.9, fatPct: 0.28 },
};

function mifflinStJeor(sex: Sex, weightLb: number, heightIn: number, age: number): number {
  const kg = weightLb * 0.453592;
  const cm = heightIn * 2.54;
  return sex === "male"
    ? 10 * kg + 6.25 * cm - 5 * age + 5
    : 10 * kg + 6.25 * cm - 5 * age - 161;
}

const groupLabel = "text-[13px] font-semibold text-ink";

export function MacroCalculator() {
  const [sex, setSex] = useState<Sex>("male");
  const [age, setAge] = useState(32);
  const [weight, setWeight] = useState(180);
  const [height, setHeight] = useState(70);
  const [activity, setActivity] = useState<Activity>("moderate");
  const [goal, setGoal] = useState<Goal>("maintain");
  const ids = useId();

  const result = useMemo(() => {
    const bmr = mifflinStJeor(sex, weight, height, age);
    const tdee = bmr * ACTIVITY_MULTIPLIERS[activity].value;
    const calories = Math.round(tdee + GOAL_DELTA[goal].value);
    const proteinG = Math.round(weight * GOAL_DELTA[goal].proteinPerLb);
    const fatG = Math.round((calories * GOAL_DELTA[goal].fatPct) / 9);
    const carbG = Math.max(
      0,
      Math.round((calories - proteinG * 4 - fatG * 9) / 4)
    );
    return { bmr: Math.round(bmr), tdee: Math.round(tdee), calories, proteinG, fatG, carbG };
  }, [sex, age, weight, height, activity, goal]);

  const ringMax = Math.max(3500, result.tdee + 600);

  return (
    <div className="grid items-stretch gap-5 lg:grid-cols-2 lg:gap-6">
      <div className="rounded-card border border-hairline bg-surface p-5 shadow-e2 sm:p-7">
        <p className="type-eyebrow text-primary-700">Interactive preview</p>
        <h3 className="mt-3 font-heading text-[24px] font-medium leading-tight text-ink sm:text-[28px]">
          Personalized Macro Calculator
        </h3>
        <p className="mt-2 text-[15px] leading-relaxed text-ink-muted">
          Enter your stats to see the exact calories and macros FuelWell would
          start you with. Real Mifflin&ndash;St Jeor math, no guesswork.
        </p>

        <div className="mt-6 space-y-5">
          <div role="group" aria-labelledby={`${ids}-sex`}>
            <p id={`${ids}-sex`} className={groupLabel}>Sex</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(["male", "female"] as const).map((s) => (
                <Chip key={s} selected={sex === s} onClick={() => setSex(s)} className="min-h-11 capitalize">
                  {s}
                </Chip>
              ))}
            </div>
          </div>

          <SliderRow id={`${ids}-age`} label="Age" value={age} min={18} max={80} suffix=" yrs" onChange={setAge} />
          <SliderRow id={`${ids}-weight`} label="Weight" value={weight} min={90} max={350} suffix=" lb" onChange={setWeight} />
          <SliderRow
            id={`${ids}-height`}
            label="Height"
            value={height}
            min={54}
            max={84}
            format={(v) => `${Math.floor(v / 12)}′ ${v % 12}″`}
            onChange={setHeight}
          />

          <div role="group" aria-labelledby={`${ids}-activity`}>
            <p id={`${ids}-activity`} className={groupLabel}>Activity Level</p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(Object.keys(ACTIVITY_MULTIPLIERS) as Activity[]).map((a) => {
                const info = ACTIVITY_MULTIPLIERS[a];
                const selected = activity === a;
                return (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setActivity(a)}
                    className={cn(
                      "fw-press min-h-12 rounded-inner px-4 py-2 text-left ring-1 ring-inset transition-colors",
                      selected
                        ? "bg-primary-700 text-white ring-primary-700"
                        : "bg-surface text-ink ring-hairline-strong hover:bg-primary-50"
                    )}
                  >
                    <span className="block text-sm font-bold">{info.label}</span>
                    <span className={cn("block text-xs", selected ? "text-white" : "text-ink-muted")}>{info.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div role="group" aria-labelledby={`${ids}-goal`}>
            <p id={`${ids}-goal`} className={groupLabel}>Goal</p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(Object.keys(GOAL_DELTA) as Goal[]).map((g) => (
                <Chip key={g} selected={goal === g} onClick={() => setGoal(g)} className="min-h-11">
                  {GOAL_DELTA[g].label.split(" ")[0]}
                </Chip>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col rounded-card border border-hairline bg-surface p-5 shadow-e2 sm:p-7" aria-live="polite">
        <p className="type-eyebrow text-primary-700">Your starting plan</p>
        <h3 className="mt-3 font-heading text-[24px] font-medium leading-tight text-ink sm:text-[28px]">
          {GOAL_DELTA[goal].label}
        </h3>

        <div className="my-6 flex justify-center">
          <Ring
            value={Math.max(1000, result.calories)}
            target={ringMax}
            label={`${result.calories.toLocaleString("en-US")} kcal a day`}
            className="size-44"
          >
            <span className="type-hero-figure text-[34px] text-ink">{result.calories.toLocaleString("en-US")}</span>
            <span className="mt-1 text-xs font-semibold text-ink-muted">kcal / day</span>
          </Ring>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <MacroTile label="Protein" grams={result.proteinG} percent={Math.round(((result.proteinG * 4) / result.calories) * 100)} meter="bg-macro-protein" />
          <MacroTile label="Carbs" grams={result.carbG} percent={Math.round(((result.carbG * 4) / result.calories) * 100)} meter="bg-macro-carbs" />
          <MacroTile label="Fat" grams={result.fatG} percent={Math.round(((result.fatG * 9) / result.calories) * 100)} meter="bg-macro-fat" />
        </div>

        <dl className="mt-6 space-y-1.5 border-t border-hairline-soft pt-5 text-[13px] text-ink-muted">
          <div className="flex items-center justify-between">
            <dt>BMR</dt>
            <dd className="font-semibold text-ink">{result.bmr.toLocaleString("en-US")} kcal</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt>TDEE</dt>
            <dd className="font-semibold text-ink">{result.tdee.toLocaleString("en-US")} kcal</dd>
          </div>
        </dl>

        <p className="mt-5 text-[13px] leading-relaxed text-ink-muted">
          Starting point only. FuelWell recalibrates your targets every week based on real
          weight trends, training load, and hunger.
        </p>
      </div>
    </div>
  );
}

function SliderRow({
  id,
  label,
  value,
  min,
  max,
  suffix,
  format,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}) {
  const shown = format ? format(value) : `${value}${suffix ?? ""}`;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <label htmlFor={id} className={groupLabel}>{label}</label>
        <span className="font-heading text-[19px] font-medium text-ink">{shown}</span>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        aria-valuetext={shown}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 w-full cursor-pointer accent-primary-700"
      />
    </div>
  );
}

function MacroTile({ label, grams, percent, meter }: { label: string; grams: number; percent: number; meter: string }) {
  return (
    <div className="rounded-inner bg-page p-3 text-center">
      <p className="text-xs font-semibold text-ink-muted">{label}</p>
      <p className="mt-1 type-figure text-ink">
        {grams}
        <span className="ml-0.5 text-xs font-semibold text-ink-muted">g</span>
      </p>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-track">
        <div className={cn("h-full rounded-full transition-[width] duration-600 ease-out-soft", meter)} style={{ width: `${Math.min(100, percent)}%` }} />
      </div>
      <p className="mt-1 text-xs text-ink-muted">{percent}%</p>
    </div>
  );
}
