import { Skeleton } from "@/components/ui/skeleton";

/**
 * Nutrition detail: header, then the week strip and day picture beside (lg)
 * or above the meal timeline, so the page does not jump on hydration.
 */
export default function NutritionLoading() {
  return (
    <div className="min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8" aria-busy="true">
      <div>
        <Skeleton className="h-8 w-56 rounded-full md:h-10" />
        <Skeleton className="mt-2.5 h-4 w-72 max-w-full rounded-full" />
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)] lg:items-start lg:gap-8">
        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="h-36" />
          <Skeleton className="h-44" />
        </div>
        <div className="min-w-0 space-y-3">
          <Skeleton className="h-6 w-40 rounded-full" />
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="ml-[34px] h-28" />
          ))}
        </div>
      </div>
    </div>
  );
}
