import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the meal-plan layout (README 8.12): header with the Day/Week
 * control, the plan-quality block and stat tiles, the week strip and the day
 * card, with grocery readiness last on phones and in the right column from lg.
 */
export default function MealPlanLoading() {
  return (
    <div className="space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <Skeleton className="h-9 w-44 rounded-full md:h-11" />
          <Skeleton className="mt-3 h-4 w-80 max-w-full rounded-full" />
        </div>
        <Skeleton className="h-[46px] w-full rounded-full sm:w-56" />
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_352px] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-4">
        <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-start-1">
          <Skeleton className="h-64" />
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-[74px] rounded-inner" />
            ))}
          </div>
        </div>

        <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          <Skeleton className="h-3 w-20 rounded-full" />
          <div className="flex gap-1.5 overflow-hidden">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[76px] min-w-[68px] flex-1 rounded-inner" />
            ))}
          </div>
          <div className="space-y-4 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
            <Skeleton className="h-3 w-24 rounded-full" />
            <Skeleton className="h-7 w-48 rounded-full" />
            <Skeleton className="h-[9px] rounded-full" />
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-24 rounded-inner" />
            ))}
          </div>
        </div>

        <Skeleton className="h-72 lg:col-start-2 lg:row-start-2" />
      </div>
    </div>
  );
}
