import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-shaped skeleton. Daily review opens with the verdict header, the next
 * step block, two disclosure rows with their tiles, the energy ledger and the
 * details row, so the page does not jump on hydration.
 */
export default function DailyReviewLoading() {
  return (
    <div
      className="min-w-0 space-y-4 px-4 pt-2 md:space-y-5 md:px-9 md:py-8"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Loading today&apos;s full review</span>

      <div>
        <Skeleton className="h-8 w-48 rounded-full md:h-10" />
        <Skeleton className="mt-2.5 h-4 w-64 max-w-full rounded-full" />
        <Skeleton className="mt-2 h-3.5 w-72 max-w-full rounded-full" />
      </div>

      {/* Next step block */}
      <Skeleton className="h-36 md:h-32" />

      {/* Overview + Daily summary disclosure rows */}
      {[4, 3].map((tiles, section) => (
        <div key={section} className="space-y-3">
          <Skeleton className="h-24" />
          <div
            className={`grid grid-cols-2 gap-3 ${
              tiles === 4 ? "lg:grid-cols-4" : "md:grid-cols-3"
            }`}
          >
            {Array.from({ length: tiles }, (_, tile) => (
              <Skeleton key={tile} className="h-32 rounded-inner" />
            ))}
          </div>
        </div>
      ))}

      {/* Energy ledger card */}
      <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
        <Skeleton className="h-3 w-28 rounded-full" />
        <Skeleton className="mt-2.5 h-6 w-64 max-w-full rounded-full" />
        <Skeleton className="mt-2 h-4 w-full max-w-xl rounded-full" />
        <div className="mt-4 flex flex-wrap gap-2">
          {[0, 1, 2, 3, 4].map((chip) => (
            <Skeleton key={chip} className="h-9 w-16 rounded-full" />
          ))}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Skeleton className="h-12 rounded-inner" />
          <Skeleton className="h-12 rounded-inner" />
        </div>
        <Skeleton className="mt-3 h-[4.75rem] rounded-inner" />
        <div className="mt-3 flex gap-2">
          <div className="flex w-9 shrink-0 flex-col justify-between pt-5 sm:w-11">
            {[0, 1, 2].map((tick) => (
              <Skeleton key={tick} className="h-2.5 w-full rounded-full" />
            ))}
          </div>
          <div className="flex min-w-0 flex-1 items-end gap-2 pt-5">
            {["h-[54%]", "h-[78%]", "h-[63%]", "h-[91%]", "h-[70%]"].map((height, index) => (
              <div key={index} className="flex h-40 min-w-0 flex-1 items-end justify-center gap-2">
                <Skeleton className={`w-8 rounded-t-check rounded-b-foot ${height}`} />
                <Skeleton className={`w-8 rounded-t-check rounded-b-foot ${height}`} />
              </div>
            ))}
          </div>
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <Skeleton key={item} className="h-24 rounded-inner" />
          ))}
        </div>
      </div>

      {/* Details row, then the two log columns */}
      <div className="space-y-3">
        <Skeleton className="h-24" />
        <div className="grid gap-4 xl:grid-cols-2">
          {[0, 1].map((panel) => (
            <Skeleton key={panel} className="h-56" />
          ))}
        </div>
      </div>
    </div>
  );
}
