import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the meal plan: title with the Week/Day control, the seven-day strip
 * and the day card with its four bars and meal rows on phones; the seven
 * column board from xl.
 */
export default function MealPlanLoading() {
  return (
    <div className="min-w-0 px-4 pt-2 md:px-9 md:pt-8">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-44 rounded-full md:h-11 md:w-56" />
        <Skeleton className="h-11 w-24 rounded-full xl:w-64" />
      </div>

      <div className="mt-4 space-y-4 xl:hidden">
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 7 }, (_, i) => (
            <Skeleton key={i} className="h-[60px] rounded-inner" />
          ))}
        </div>
        <div className="space-y-3 rounded-card border border-hairline bg-surface p-4 shadow-e1">
          <Skeleton className="h-3 w-24 rounded-full" />
          <Skeleton className="h-6 w-40 rounded-full" />
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-7 rounded-full" />
          ))}
        </div>
        <div className="divide-y divide-hairline-soft rounded-card border border-hairline bg-surface shadow-e1">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex items-center gap-3 p-3">
              <Skeleton className="size-[72px] shrink-0 rounded-inner" />
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-3 w-20 rounded-full" />
                <Skeleton className="h-5 w-44 max-w-full rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 hidden grid-cols-7 gap-4 xl:grid">
        {Array.from({ length: 7 }, (_, column) => (
          <div key={column} className="space-y-3">
            <Skeleton className="h-4 w-24 rounded-full" />
            <Skeleton className="h-24 rounded-card" />
            {column < 4 && Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-44 rounded-card" />)}
          </div>
        ))}
      </div>
    </div>
  );
}
