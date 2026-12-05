import { Skeleton } from "@/components/ui/skeleton";

/**
 * Nutrition detail: header, the next-action block, the meal ledger and edit
 * panel in the main column, and the four target tiles (beside it from lg).
 */
export default function NutritionLoading() {
  return (
    <div className="min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8" aria-busy="true">
      <div>
        <Skeleton className="h-8 w-56 rounded-full md:h-10" />
        <Skeleton className="mt-2.5 h-4 w-80 max-w-full rounded-full" />
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <Skeleton className="order-1 h-44 md:h-40" />
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="order-3 h-40" />
          ))}
        </div>
        <div className="order-2 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-32 rounded-inner" />
          ))}
        </div>
      </div>
    </div>
  );
}
