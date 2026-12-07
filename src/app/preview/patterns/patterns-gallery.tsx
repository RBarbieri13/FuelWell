"use client";

import { useMemo, useRef, useState } from "react";
import { Plus, SlidersHorizontal } from "lucide-react";
import { BodyMap, type MuscleGroup } from "@/components/patterns/body-map";
import { ExercisePhoto } from "@/components/patterns/exercise-photo";
import { FacetBar, FacetChoices, type Facet } from "@/components/patterns/facet-bar";
import { FilterPanel } from "@/components/patterns/filter-panel";
import { MediaCard } from "@/components/patterns/media-card";
import { Plate } from "@/components/patterns/plate";
import { FOOD_SUBJECTS, TASTE_SUBJECTS } from "@/components/patterns/plates/food-art";
import { MOVEMENT_FAMILIES, MOVEMENT_SETTINGS, POSES } from "@/components/patterns/plates/movement-art";
import { Popover } from "@/components/patterns/popover";
import { ResponsiveSheet } from "@/components/patterns/responsive-sheet";
import { Stepper } from "@/components/patterns/stepper";
import { Badge, Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Check, type CheckState } from "@/components/ui/check";
import { Chip } from "@/components/ui/chip";
import { Sheet, SheetFootActions } from "@/components/ui/sheet";
import { Toast, useUndoToast } from "@/components/ui/toast";
import { Toggle } from "@/components/ui/toggle";
import { PHOTO_EXERCISE_NAMES } from "@/lib/exercise-diagrams";
import { RECIPES } from "@/lib/recipes-data";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4 border-t border-hairline pt-6">
      <h2 id={id} className="type-statement text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Caption({ children }: { children: React.ReactNode }) {
  return <p className="type-eyebrow text-ink-muted">{children}</p>;
}

const MEALS = ["Breakfast", "Lunch", "Dinner", "Snack"] as const;
type Meal = (typeof MEALS)[number];
const TIMES = [
  { value: "15", label: "Up to 15 min" },
  { value: "30", label: "Up to 30 min" },
  { value: "45", label: "Up to 45 min" },
] as const;
type Time = (typeof TIMES)[number]["value"];
const SORTS = [
  { value: "match", label: "Best match" },
  { value: "protein", label: "Most protein" },
  { value: "quick", label: "Quickest" },
] as const;
type Sort = (typeof SORTS)[number]["value"];

function useRecipeFacets() {
  const [query, setQuery] = useState("");
  const [meals, setMeals] = useState<Meal[]>([]);
  const [time, setTime] = useState<Time[]>([]);
  const [sort, setSort] = useState<Sort>("match");

  const base = useMemo(
    () => RECIPES.filter((recipe) => !query || recipe.title.toLowerCase().includes(query.toLowerCase())),
    [query],
  );
  const results = base.filter(
    (recipe) =>
      (meals.length === 0 || meals.includes(recipe.meal)) &&
      (time.length === 0 || recipe.minutes <= Number(time[0])),
  );
  const mealCount = (meal: Meal) => base.filter((recipe) => recipe.meal === meal).length;

  const facets: Facet[] = [
    {
      id: "meal",
      label: "Meal",
      count: meals.length,
      onClear: () => setMeals([]),
      content: (
        <FacetChoices
          label="Meal"
          choices={MEALS.map((meal) => ({ value: meal, label: meal, count: mealCount(meal) }))}
          selected={meals}
          onChange={setMeals}
        />
      ),
    },
    {
      id: "time",
      label: "Time",
      valueLabel: TIMES.find((t) => t.value === time[0])?.label,
      onClear: () => setTime([]),
      content: <FacetChoices label="Time" mode="single" choices={TIMES} selected={time} onChange={setTime} />,
    },
    { id: "diet", label: "Diet", content: <p className="text-sm text-ink-muted">Diet choices go here.</p> },
  ];

  return {
    search: { value: query, onChange: setQuery, placeholder: "Search recipes" },
    facets,
    results,
    sort: { value: sort, options: SORTS, onChange: setSort },
    clearAll: () => {
      setMeals([]);
      setTime([]);
    },
  };
}

function FacetDemo() {
  const { search, facets, results, sort, clearAll } = useRecipeFacets();
  return (
    <FacetBar
      search={search}
      resultCount={results.length}
      resultNoun={{ one: "recipe", other: "recipes" }}
      sort={sort}
      onClearAll={clearAll}
      bleed
      leading={
        <Chip kind="filter" aria-label="All filters" className="h-10 px-3">
          <SlidersHorizontal aria-hidden="true" className="size-4" />
        </Chip>
      }
      facets={facets}
    />
  );
}

function PanelDemo() {
  const { search, facets, results, clearAll } = useRecipeFacets();
  const [fits, setFits] = useState(false);
  return (
    <div className="grid min-w-0 gap-4 md:grid-cols-[280px_minmax(0,1fr)] md:items-start">
      <FilterPanel
        facets={facets}
        search={search}
        onClearAll={clearAll}
        sticky={false}
        footer={
          <div className="flex min-h-11 items-center justify-between gap-3">
            <span id="fits-label" className="type-label text-ink">
              Fits what&apos;s left
            </span>
            <Toggle aria-labelledby="fits-label" checked={fits} onCheckedChange={setFits} />
          </div>
        }
      />
      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-[13px] text-ink-muted">
          <b className="font-bold text-ink">{results.length}</b> recipes
        </p>
        {results.slice(0, 3).map((recipe) => (
          <MediaCard
            key={recipe.id}
            layout="row"
            onOpen={() => undefined}
            plate={<Plate kind="food" subject={recipe.title} hints={{ category: recipe.meal }} />}
            title={recipe.title}
            meta={`${recipe.minutes} min · ${recipe.perServing.calories} kcal`}
          />
        ))}
      </div>
    </div>
  );
}

function ToggleCheckDemo() {
  const [on, setOn] = useState(true);
  const [diets, setDiets] = useState<Record<string, boolean>>({ Vegan: true, "Low fat": false, "Low carb": false });
  const all = Object.values(diets);
  const allState: CheckState = all.every(Boolean) ? true : all.some(Boolean) ? "mixed" : false;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="flex flex-col gap-1">
        {[
          { id: "t1", label: "Reminders", checked: on, set: setOn, disabled: false },
          { id: "t2", label: "Off state", checked: false, set: () => undefined, disabled: false },
          { id: "t3", label: "Disabled", checked: true, set: () => undefined, disabled: true },
        ].map((row) => (
          <div key={row.id} className="flex min-h-11 items-center justify-between gap-3">
            <span id={row.id} className="type-label text-ink">
              {row.label}
            </span>
            <Toggle aria-labelledby={row.id} checked={row.checked} onCheckedChange={row.set} disabled={row.disabled} />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex min-h-11 items-center gap-3">
          <Check
            aria-labelledby="diet-all"
            checked={allState}
            onCheckedChange={(next) => setDiets(Object.fromEntries(Object.keys(diets).map((k) => [k, next])))}
          />
          <span id="diet-all" className="type-label text-ink">
            All diets
          </span>
        </div>
        {Object.entries(diets).map(([name, value]) => (
          <div key={name} className="flex min-h-11 items-center gap-3 pl-6">
            <Check size="sm" aria-labelledby={`diet-${name.replace(/\s+/g, "-")}`} checked={value} onCheckedChange={(next) => setDiets({ ...diets, [name]: next })} />
            <span id={`diet-${name.replace(/\s+/g, "-")}`} className="text-sm font-semibold text-ink">
              {name}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SheetDemo() {
  const [open, setOpen] = useState<"sheet" | "popover" | "responsive" | null>(null);
  const [picked, setPicked] = useState<string[]>(["Chicken"]);
  const popAnchor = useRef<HTMLButtonElement>(null);
  const respAnchor = useRef<HTMLButtonElement>(null);
  const body = (
    <FacetChoices
      label="Protein"
      choices={["Chicken", "Salmon", "Tofu", "Eggs", "Beans", "Turkey"].map((v, i) => ({ value: v, label: v, count: [42, 18, 12, 30, 0, 9][i] }))}
      selected={picked}
      onChange={setPicked}
    />
  );
  const foot = <SheetFootActions onClear={() => setPicked([])} clearDisabled={!picked.length} onDone={() => setOpen(null)} doneLabel="Show 128 results" />;
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => setOpen("sheet")}>
        Sheet
      </Button>
      <Button ref={popAnchor} variant="secondary" onClick={() => setOpen(open === "popover" ? null : "popover")}>
        Popover
      </Button>
      <Button ref={respAnchor} variant="secondary" onClick={() => setOpen(open === "responsive" ? null : "responsive")}>
        ResponsiveSheet
      </Button>
      <Sheet open={open === "sheet"} onOpenChange={(o) => !o && setOpen(null)} eyebrow="Filter" title="Protein" foot={foot}>
        {body}
      </Sheet>
      <Popover open={open === "popover"} onOpenChange={(o) => !o && setOpen(null)} anchor={popAnchor} title="Protein" foot={foot}>
        {body}
      </Popover>
      <ResponsiveSheet open={open === "responsive"} onOpenChange={(o) => !o && setOpen(null)} anchor={respAnchor} title="Protein" foot={foot}>
        {body}
      </ResponsiveSheet>
    </div>
  );
}

function ToastDemo() {
  const [items, setItems] = useState(["Oats", "Greek yogurt", "Blueberries"]);
  const [plain, setPlain] = useState(false);
  const { showUndo, undoToast } = useUndoToast();
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2">
        {items.map((item, index) => (
          <li key={item} className="flex min-h-11 items-center justify-between rounded-inner bg-surface px-3 ring-1 ring-hairline">
            <span className="type-label text-ink">{item}</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setItems((list) => list.filter((x) => x !== item));
                showUndo(`${item} removed`, () =>
                  setItems((list) => [...list.slice(0, index), item, ...list.slice(index)]),
                );
              }}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => setItems(["Oats", "Greek yogurt", "Blueberries"])}>
          Reset list
        </Button>
        <Button variant="secondary" onClick={() => setPlain(true)}>
          Plain toast
        </Button>
      </div>
      {plain && <Toast onDismiss={() => setPlain(false)}>Meal logged</Toast>}
      {undoToast}
    </div>
  );
}

function StepperDemo() {
  const [servings, setServings] = useState(2);
  const [grams, setGrams] = useState(150);
  const [kg, setKg] = useState(22.5);
  return (
    <div className="flex flex-wrap items-center gap-4">
      <Stepper label="Servings" value={servings} onChange={setServings} min={1} max={12} />
      <Stepper label="Amount" value={grams} onChange={setGrams} min={0} max={2000} step={10} unit="g" repeat />
      <Stepper label="Weight" value={kg} onChange={setKg} min={0} step={2.5} unit="kg" size="sm" repeat />
      <Stepper label="Locked" value={1} onChange={() => undefined} min={1} max={1} disabled />
    </div>
  );
}

function BodyMapDemo() {
  const [selected, setSelected] = useState<MuscleGroup[]>(["quads"]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-6">
        <div className="flex flex-col gap-2">
          <Caption>Intensity, sm</Caption>
          <BodyMap size="sm" captions={false} highlight={{ chest: 1, shoulders: 0.6, arms: 0.3 }} />
        </div>
        <div className="flex flex-col gap-2">
          <Caption>Soreness, rose</Caption>
          <BodyMap tone="rose" highlight={{ hamstrings: 0.9, glutes: 0.5, back: 0.2 }} />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Caption>Selectable with labels, lg</Caption>
        <BodyMap
          size="lg"
          className="max-w-full"
          selected={selected}
          onSelect={(group) =>
            setSelected((list) => (list.includes(group) ? list.filter((g) => g !== group) : [...list, group]))
          }
          labels={{ chest: "Push 37", core: "Core 14", quads: "Squat 22", back: "Pull 31", glutes: "Hinge 18" }}
          highlight={{ chest: 0.7, back: 0.5, core: 0.3 }}
        />
      </div>
    </div>
  );
}

const SAMPLE_RECIPES = RECIPES.slice(0, 3);

export function PatternsGallery() {
  const [saved, setSaved] = useState<string | null>(SAMPLE_RECIPES[1]?.id ?? null);
  return (
    <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-8 bg-page px-4 pt-8 pb-40 md:px-8">
      <header className="flex flex-col gap-2">
        <p className="type-eyebrow text-primary-700">Preview only</p>
        <h1 className="type-display text-ink">Pattern gallery</h1>
        <p className="type-verdict text-ink-muted">The shared Foundation patterns in their main states.</p>
      </header>

      <Section id="facet" title="FacetBar">
        <FacetDemo />
      </Section>

      <Section id="panel" title="FilterPanel, same facet config">
        <PanelDemo />
      </Section>

      <Section id="sheet" title="Sheet, Popover, ResponsiveSheet">
        <SheetDemo />
      </Section>

      <Section id="media" title="MediaCard">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SAMPLE_RECIPES.map((recipe, i) => (
            <MediaCard
              key={recipe.id}
              href={`/app/recipes/${recipe.id}`}
              plate={<Plate kind="food" subject={recipe.title} hints={{ category: recipe.meal }} />}
              plateTag={i === 0 ? <Tag size="md">{recipe.meal}</Tag> : undefined}
              title={recipe.title}
              meta={`${recipe.minutes} min · ${recipe.perServing.calories} kcal`}
              selected={saved === recipe.id}
              tags={
                <>
                  <Tag variant="info">{recipe.perServing.protein}g protein</Tag>
                  <Tag variant="neutral">{recipe.meal}</Tag>
                </>
              }
              action={
                <Button
                  size="icon"
                  variant="secondary"
                  aria-label={`Save ${recipe.title}`}
                  aria-pressed={saved === recipe.id}
                  onClick={() => setSaved(saved === recipe.id ? null : recipe.id)}
                >
                  <Plus aria-hidden="true" className="size-4" />
                </Button>
              }
            />
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <MediaCard
            layout="row"
            onOpen={() => undefined}
            plate={<ExercisePhoto name="Push-up" label="" />}
            title="Push-up"
            meta="3 sets · 8 to 12 reps"
            tags={<Tag>Push</Tag>}
          />
          <MediaCard
            layout="row"
            onOpen={() => undefined}
            plate={<ExercisePhoto name="Bulgarian split squat" label="" />}
            title="Bulgarian split squat, a long title that wraps to two lines"
            meta="Drawn plate, no checked photo"
            tags={
              <>
                <Tag variant="recovery">Mobility</Tag>
                <Tag variant="alert">Sore</Tag>
              </>
            }
          />
        </div>
      </Section>

      <Section id="plates" title="Plates">
        <Caption>Food</Caption>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {FOOD_SUBJECTS.map((subject) => (
            <figure key={subject} className="m-0 flex flex-col gap-1">
              <div className="aspect-[16/10] overflow-hidden rounded-inner bg-mint-block">
                <Plate kind="food" subject={subject} className="size-full" />
              </div>
              <figcaption className="type-meta text-ink-muted">{subject}</figcaption>
            </figure>
          ))}
        </div>
        <Caption>Taste</Caption>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
          {TASTE_SUBJECTS.map((subject) => (
            <figure key={subject} className="m-0 flex flex-col gap-1">
              <div className="aspect-[16/10] overflow-hidden rounded-inner bg-mint-block">
                <Plate kind="taste" subject={subject} className="size-full" />
              </div>
              <figcaption className="type-meta text-ink-muted">{subject}</figcaption>
            </figure>
          ))}
        </div>
        <Caption>Movement families × settings</Caption>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {MOVEMENT_FAMILIES.map((family, i) => {
            const setting = MOVEMENT_SETTINGS[i % MOVEMENT_SETTINGS.length];
            return (
              <figure key={family} className="m-0 flex flex-col gap-1">
                <div className="aspect-[16/10] overflow-hidden rounded-inner bg-mint-block">
                  <Plate kind="workout" subject={family} hints={{ setting }} className="size-full" />
                </div>
                <figcaption className="type-meta text-ink-muted">
                  {family} · {setting}
                </figcaption>
              </figure>
            );
          })}
        </div>
        <Caption>Every pose</Caption>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {MOVEMENT_FAMILIES.flatMap((family) =>
            POSES[family].map((pose) => (
              <figure key={`${family}-${pose.name}`} className="m-0 flex flex-col gap-1">
                <div className="aspect-[16/10] overflow-hidden rounded-inner bg-mint-block">
                  <Plate kind="workout" subject={family} spec={{ kind: "movement", family, setting: "none", seed: pose.name, matched: true }} className="size-full" />
                </div>
                <figcaption className="type-meta truncate text-ink-muted">
                  {family} · {pose.name}
                </figcaption>
              </figure>
            )),
          )}
        </div>
      </Section>

      <Section id="photos" title="ExercisePhoto, every checked photo">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
          {PHOTO_EXERCISE_NAMES.map((name) => (
            <figure key={name} className="m-0 flex flex-col gap-1">
              <div className="relative aspect-[16/10] overflow-hidden rounded-inner">
                <ExercisePhoto name={name} label="" className="absolute inset-0" />
              </div>
              <figcaption className="type-meta truncate text-ink-muted">{name}</figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section id="body" title="BodyMap">
        <BodyMapDemo />
      </Section>

      <Section id="toast" title="Toast and undo toast">
        <ToastDemo />
      </Section>

      <Section id="stepper" title="Stepper">
        <StepperDemo />
      </Section>

      <Section id="toggle" title="Toggle and Check">
        <ToggleCheckDemo />
      </Section>

      <Section id="ui" title="ui primitives">
        <div className="flex flex-wrap gap-2">
          {(["default", "info", "warning", "error", "fat", "recovery", "alert", "neutral"] as const).map((variant) => (
            <Badge key={variant} variant={variant} dot>
              {variant}
            </Badge>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip>Action</Chip>
          <Chip selected>Choice on</Chip>
          <Chip kind="filter">Filter</Chip>
          <Chip kind="filter" selected>
            Filter on
          </Chip>
        </div>
        <div className="flex flex-wrap gap-2">
          {(["primary", "secondary", "tonal", "ghost", "danger"] as const).map((variant) => (
            <Button key={variant} variant={variant}>
              {variant}
            </Button>
          ))}
        </div>
        <p className="type-label text-ink">type-label: 15/600</p>
        <p className="type-meta text-ink-muted">type-meta: 12/400 in ink-muted</p>
      </Section>
    </main>
  );
}
