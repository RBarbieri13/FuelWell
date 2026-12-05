import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-shaped pending state for /app/log. It mirrors the real layout (header,
 * meal-slot chips, method switch, search field, results list card, totals
 * card in the desktop rail) so the swap to live content is a fill, not a reflow.
 */
export default function LogLoading() {
  return (
    <div
      className="mx-auto w-full min-w-0 px-4 pt-2 md:px-9 md:py-8"
      role="status"
      aria-label="Loading meal logging"
    >
      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_352px] lg:gap-10">
        <div className="min-w-0 space-y-4 md:space-y-5">
          <div className="space-y-2.5">
            <Skeleton className="h-9 w-48 rounded-full md:h-11" />
            <Skeleton className="h-4 w-72 max-w-full rounded-full" />
          </div>

          <div className="space-y-2.5">
            <Skeleton className="h-3 w-24 rounded-full" />
            <div className="grid grid-cols-2 gap-1.5 min-[360px]:grid-cols-4">
              {Array.from({ length: 4 }, (_, i) => (
                <Skeleton key={i} className="h-10 rounded-full" />
              ))}
            </div>
          </div>

          <Skeleton className="h-[46px] rounded-full" />
          <Skeleton className="h-4 w-3/4 max-w-md rounded-full" />
          <Skeleton className="h-12 rounded-full" />

          <div className="flex flex-wrap gap-2">
            {["w-24", "w-20", "w-16", "w-16"].map((w, i) => (
              <Skeleton key={i} className={`h-9 rounded-full ${w}`} />
            ))}
          </div>

          <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="space-y-2 px-4 py-3.5">
                <Skeleton className="h-4 w-1/2 rounded-full" />
                <Skeleton className="h-3 w-2/3 rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <div className="min-w-0">
          <div className="space-y-4 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
            <Skeleton className="h-5 w-36 rounded-full" />
            <Skeleton className="h-3 w-56 max-w-full rounded-full" />
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-24 rounded-inner" />
            ))}
          </div>
        </div>
      </div>

      <span className="sr-only">Loading meal logging…</span>
    </div>
  );
}
