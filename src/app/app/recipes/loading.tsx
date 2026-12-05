import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the Recipes layout (README 8.12): verdict header, remaining-macro
 * tags, search and filter rows, the summary column (stat tiles + best fit)
 * and the recipe cards, in the same phone order and desktop two-column grid
 * so the page does not reflow when data lands.
 */
export default function RecipesLoading() {
  return (
    <div className="space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8">
      <div>
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-9 w-36 rounded-full md:h-11" />
          <Skeleton className="h-11 w-40 rounded-full md:h-9" />
        </div>
        <Skeleton className="mt-3 h-5 w-56 rounded-full" />
        <Skeleton className="mt-2 h-4 w-full max-w-xl rounded-full" />
      </div>

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_352px] lg:gap-x-10 lg:gap-y-5">
        <div className="min-w-0 space-y-4 lg:col-start-1 lg:row-start-1">
          <div className="flex flex-wrap gap-1.5">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-7 w-24 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-[46px] rounded-full" />
          <div className="flex gap-2 overflow-hidden">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-9 w-24 shrink-0 rounded-full" />
            ))}
          </div>
        </div>

        <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-[74px] rounded-inner" />
            ))}
          </div>
          <Skeleton className="h-28" />
        </div>

        <div className="min-w-0 space-y-3.5 lg:col-start-1 lg:row-start-2">
          <Skeleton className="h-3 w-24 rounded-full" />
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="space-y-3 rounded-card border border-hairline bg-surface p-4 shadow-e2">
                <div className="flex justify-between">
                  <Skeleton className="h-3 w-20 rounded-full" />
                  <Skeleton className="h-3 w-12 rounded-full" />
                </div>
                <Skeleton className="h-6 w-3/4 rounded-full" />
                <Skeleton className="h-2 rounded-full" />
                <Skeleton className="h-5 w-2/3 rounded-full" />
                <Skeleton className="h-11 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
