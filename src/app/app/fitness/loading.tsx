import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the Activity-detail route: header, the next-action block, the four
 * target tiles, the activity list cards and the workout manager, then the two
 * footer notes. Same rhythm and radii as the loaded page, so first paint
 * doesn't reflow.
 */
export default function FitnessLoading() {
  return (
    <div className="min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8" aria-busy="true">
      <div>
        <Skeleton className="h-8 w-44 rounded-full md:h-10 md:w-56" />
        <Skeleton className="mt-2.5 h-4 w-72 max-w-full rounded-full" />
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <Skeleton className="order-1 h-44 md:h-40" />
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="order-3 rounded-card border border-hairline bg-surface p-4 shadow-e2"
            >
              <div className="flex items-start gap-3">
                <Skeleton className="size-5 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-5 w-48 max-w-full rounded-full" />
                  <Skeleton className="h-3.5 w-2/3 rounded-full" />
                </div>
                <Skeleton className="h-6 w-14 shrink-0 rounded-full" />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[0, 1, 2, 3].map((stat) => (
                  <Skeleton key={stat} className="h-12 rounded-inner" />
                ))}
              </div>
            </div>
          ))}
          <div className="order-3 space-y-3 rounded-card border border-hairline bg-surface p-4 shadow-e2">
            <Skeleton className="h-5 w-44 max-w-full rounded-full" />
            <Skeleton className="h-3.5 w-64 max-w-full rounded-full" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton className="h-12 rounded-full" />
              <Skeleton className="h-12 rounded-full" />
            </div>
          </div>
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <div className="order-2 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-2">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-32 rounded-inner" />
            ))}
          </div>
          <Skeleton className="order-4 h-36" />
          <Skeleton className="order-4 h-28" />
        </div>
      </div>
    </div>
  );
}
