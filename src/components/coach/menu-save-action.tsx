"use client";

import { Info } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { Stepper } from "@/components/patterns/stepper";
import { formatMealType, type MealType } from "@/lib/fuelwell-data";
import { useDayLog } from "@/lib/use-day-log";
import { MACRO_COLOR } from "@/components/coach/artifacts/card-family";

const mealTypes: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export type MenuSaveOption = {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  sourceNote: string;
};

/** COA-04 save step: pick the meal, nudge the four numbers, then save to today's log. */
export function MenuSaveSheet({
  option,
  open,
  onOpenChange,
  defaultMeal,
  onSaved,
}: {
  option: MenuSaveOption;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultMeal: MealType;
  onSaved: (meal: MealType) => void;
}) {
  const { addMeal } = useDayLog();
  const [mealType, setMealType] = useState<MealType>(defaultMeal);
  const [calories, setCalories] = useState(option.calories);
  const [protein, setProtein] = useState(option.protein);
  const [carbs, setCarbs] = useState(option.carbs);
  const [fat, setFat] = useState(option.fat);
  const saveLabel = `Save to ${formatMealType(mealType).toLowerCase()}`;

  function save() {
    addMeal({
      mealType,
      name: option.name,
      items: [{ name: option.name, servings: 1, calories, protein, carbs, fat }],
    });
    onOpenChange(false);
    onSaved(mealType);
  }

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      eyebrow="Save from menu"
      title={option.name}
      closeLabel="Close save"
      foot={
        <div className="flex w-full gap-2">
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="flex-1" onClick={save}>
            {saveLabel}
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div role="group" aria-label="Meal">
          <p className="text-[13px] font-semibold text-ink-muted">Meal</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {mealTypes.map((type) => (
              <Chip key={type} selected={mealType === type} onClick={() => setMealType(type)} className="px-4">
                {formatMealType(type)}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
          <MacroStepper label="Calories" unit="kcal" color={MACRO_COLOR.calories} value={calories} onChange={setCalories} step={10} />
          <MacroStepper label="Protein" unit="g" color={MACRO_COLOR.protein} value={protein} onChange={setProtein} />
          <MacroStepper label="Carbs" unit="g" color={MACRO_COLOR.carbs} value={carbs} onChange={setCarbs} />
          <MacroStepper label="Fat" unit="g" color={MACRO_COLOR.fat} value={fat} onChange={setFat} />
        </div>
        <p className="flex items-start gap-2 text-[13px] leading-normal text-ink-muted">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
          <span className="min-w-0">{option.sourceNote}</span>
        </p>
      </div>
    </Sheet>
  );
}

function MacroStepper({
  label,
  unit,
  color,
  value,
  onChange,
  step = 1,
}: {
  label: string;
  unit: string;
  color: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
}) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-ink">
        <span aria-hidden="true" className="size-2 rounded-full" style={{ backgroundColor: color }} />
        {label}
      </p>
      <Stepper className="mt-2" label={label} value={value} onChange={onChange} min={0} step={step} unit={unit} repeat />
    </div>
  );
}
