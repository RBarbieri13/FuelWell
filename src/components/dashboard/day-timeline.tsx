import Link from "next/link";
import { Barcode, Camera, Cookie, Dumbbell, Plus, Scale, Search, type LucideIcon } from "lucide-react";
import { SplitBar } from "@/components/ui/split-bar";
import { Timeline, TimelineItem, TimelineNow } from "@/components/ui/timeline";
import { SMALL_LINK } from "@/components/dashboard/next-step-mint";
import { cn } from "@/lib/utils/cn";
import { formatMealType, sumMealItems, type MealRecord, type MealType } from "@/lib/fuelwell-data";
import { SampleTag, isSampleMeal } from "@/components/patterns/sample-tag";

const SLOTS: readonly MealType[] = ["breakfast", "lunch", "dinner", "snack"];

const ROW_BUTTON = cn(SMALL_LINK, "shrink-0");

/**
 * TDY-02: the day in order. Logged meals, the Now line with what is left, the
 * next open slot with its three ways in, then what else the day can hold.
 */
export function DayTimeline({
  meals,
  nowStatus,
  openSlot,
  workoutSummary,
  weighIn,
  onLogWeight,
  sampleMeals,
  className,
}: {
  meals: MealRecord[];
  nowStatus: string;
  openSlot: MealType;
  /** e.g. "Strength · 40 min", or null when nothing is logged today. */
  workoutSummary: { text: string; sample: boolean } | null;
  weighIn: { today: boolean; text: string };
  onLogWeight: () => void;
  sampleMeals: boolean;
  className?: string;
}) {
  const loggedSlots = SLOTS.filter((slot) => meals.some((meal) => meal.mealType === slot)).length;
  const slotWord = formatMealType(openSlot);
  const slotLower = slotWord.toLowerCase();
  const slotHref = `/app/log?meal=${openSlot}`;
  const snackOpen = openSlot !== "snack" && !meals.some((meal) => meal.mealType === "snack");

  return (
    <section aria-labelledby="dashboard-day-heading" className={cn("min-w-0", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="dashboard-day-heading" className="type-eyebrow text-primary-700">
          Your day
        </h2>
        <p className="text-[13px] text-ink-muted">
          {loggedSlots} of 4 meals
        </p>
      </div>
      <Timeline>
        {meals.map((meal) => {
          const totals = sumMealItems(meal.items);
          return (
            <TimelineItem key={meal.id} state="done">
              <Link
                href="/app/nutrition"
                className="fw-press flex items-center justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3.5 shadow-e2 transition-colors hover:border-primary-200 md:px-[18px]"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2">
                    <span className="type-eyebrow text-primary-700">{formatMealType(meal.mealType)}</span>
                    {sampleMeals && isSampleMeal(meal) && <SampleTag />}
                  </p>
                  <p className="type-card-title mt-1.5 text-ink">{meal.name}</p>
                  <div className="mt-2.5 w-[120px] max-w-full">
                    <SplitBar
                      protein={totals.protein}
                      carbs={totals.carbs}
                      fat={totals.fat}
                      label={`Protein ${totals.protein} g, carbs ${totals.carbs} g, fat ${totals.fat} g`}
                    />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="type-figure whitespace-nowrap text-ink">
                    {totals.calories.toLocaleString("en-US")}{" "}
                    <span className="font-sans text-xs font-normal text-ink-muted">kcal</span>
                  </p>
                  <p className="mt-1 whitespace-nowrap text-xs text-ink-muted">{totals.protein}g protein</p>
                </div>
              </Link>
            </TimelineItem>
          );
        })}
        <TimelineNow status={nowStatus} />
        <TimelineItem state="open">
          <div className="rounded-card border border-dashed border-mint-line bg-surface/60 p-4 md:px-[18px]">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="type-eyebrow text-primary-700">{slotWord}</p>
                <p className="type-card-title mt-1.5 text-ink">Open slot</p>
              </div>
              <Link href={slotHref} className={ROW_BUTTON}>
                <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.6} />
                Log {slotLower}
              </Link>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <WayIn href={`${slotHref}&mode=search`} icon={Search} label="Search" name={`Search foods for ${slotLower}`} />
              <WayIn href={`${slotHref}&mode=photo`} icon={Camera} label="Photo" name={`Log ${slotLower} from a photo`} />
              <WayIn href={`${slotHref}&mode=scan`} icon={Barcode} label="Scan" name={`Scan a barcode for ${slotLower}`} />
            </div>
          </div>
        </TimelineItem>
        <LaterRow
          done={workoutSummary !== null}
          icon={Dumbbell}
          title="Workout"
          detail={workoutSummary?.text ?? "Nothing logged today"}
          sample={workoutSummary?.sample}
          action={
            <Link href="/app/workouts" className={ROW_BUTTON}>
              {workoutSummary ? "Workouts" : "Log workout"}
            </Link>
          }
        />
        <LaterRow
          done={weighIn.today}
          icon={Scale}
          title="Weigh-in"
          detail={weighIn.text}
          action={
            <button type="button" onClick={onLogWeight} aria-haspopup="dialog" className={ROW_BUTTON}>
              Log weight
            </button>
          }
        />
        {snackOpen && (
          <LaterRow
            done={false}
            icon={Cookie}
            title="Snack"
            detail="Optional"
            action={
              <Link href="/app/log?meal=snack" aria-label="Add a snack" className={ROW_BUTTON}>
                Add
              </Link>
            }
          />
        )}
      </Timeline>
    </section>
  );
}

function WayIn({ href, icon: Icon, label, name }: { href: string; icon: LucideIcon; label: string; name: string }) {
  return (
    <Link href={href} aria-label={name} className={cn(SMALL_LINK, "text-ink")}>
      <Icon aria-hidden="true" className="size-4" strokeWidth={2.2} />
      {label}
    </Link>
  );
}

function LaterRow({
  done,
  icon: Icon,
  title,
  detail,
  action,
  sample = false,
}: {
  done: boolean;
  icon: LucideIcon;
  title: string;
  detail: string;
  action: React.ReactNode;
  sample?: boolean;
}) {
  return (
    <TimelineItem state={done ? "done" : "later"} nodeClassName="top-3">
      <div className="flex min-h-12 items-center gap-3">
        <Icon aria-hidden="true" className="size-5 shrink-0 text-ink" strokeWidth={1.9} />
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[15px] font-semibold leading-snug text-ink">
            {title}
            {sample && <SampleTag />}
          </p>
          <p className="text-[13px] leading-snug text-ink-muted">{detail}</p>
        </div>
        {action}
      </div>
    </TimelineItem>
  );
}
