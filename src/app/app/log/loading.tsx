import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-shaped pending state for /app/log. It mirrors the real layout (title and meal pill,
 * the four ways to log, the search field, quick picks, and the current meal in the desktop
 * rail) so the swap to live content is a fill, not a reflow.
 */
export default function LogLoading() {
  return (
    <div className="mx-auto w-full min-w-0 px-4 pt-2 md:px-9 md:py-8" role="status" aria-label="Loading meal logging">
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-4 md:space-y-5">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2.5">
              <Skeleton className="h-9 w-48 rounded-full md:h-11" />
              <Skeleton className="h-4 w-56 max-w-full rounded-full" />
            </div>
            <Skeleton className="h-11 w-28 shrink-0 rounded-full" />
          </div>

          <div className="grid grid-cols-4 gap-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-[74px] rounded-card" />
            ))}
          </div>

          <Skeleton className="h-12 rounded-full" />
          <Skeleton className="h-11 rounded-full" />

          <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3.5">
                <div className="min-w-0 flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2 rounded-full" />
                  <Skeleton className="h-3 w-2/3 rounded-full" />
                </div>
                <Skeleton className="size-11 shrink-0 rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="hidden min-w-0 space-y-5 lg:block">
          <Skeleton className="h-56 rounded-card" />
          <Skeleton className="h-72 rounded-card" />
        </div>
      </div>

      <span className="sr-only">Loading meal logging…</span>
    </div>
  );
}
