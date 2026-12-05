import { Skeleton } from "@/components/ui/skeleton";

const BAR_HEIGHTS = ["h-[62%]", "h-[84%]", "h-[71%]", "h-[96%]", "h-[58%]", "h-[79%]", "h-[88%]"];

/**
 * Route-shaped skeleton. A generic card stack made the chart-heavy Progress
 * page jump on hydration; this mirrors the real layout (header, signal block,
 * chart card with its axis strip, stat tiles and side cards, weight trend) and
 * uses the same desktop grid placement so the transition settles instead of
 * reflowing.
 */
export default function ProgressLoading() {
  return (
    <div
      className="flex flex-col gap-4 px-4 pt-2 md:px-9 md:py-8 lg:grid lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-x-10 lg:gap-y-4"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Loading your progress trends</span>

      <div className="lg:col-span-2">
        <Skeleton className="h-9 w-40 rounded-full md:h-11" />
        <Skeleton className="mt-2.5 h-4 w-72 max-w-full rounded-full" />
      </div>

      {/* Signal block with its next-step row */}
      <Skeleton className="h-60 lg:col-start-1 lg:row-start-2" />

      {/* Chart card: title, series track, legend, y-axis gutter, bars, axis strip */}
      <div className="min-w-0 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px] lg:col-start-1 lg:row-start-3">
        <Skeleton className="h-5 w-56 max-w-full rounded-full" />
        <Skeleton className="mt-2 h-4 w-full max-w-md rounded-full" />
        <Skeleton className="mt-4 h-[46px] w-full rounded-full" />
        <Skeleton className="mt-4 h-4 w-60 max-w-full rounded-full" />
        <div className="mt-3 flex gap-2">
          <div className="w-10 shrink-0" />
          <div className="min-w-0 flex-1 pt-5">
            <div className="flex h-42 items-end gap-1.5 border-b border-hairline-strong sm:gap-2.5">
              {BAR_HEIGHTS.map((height, index) => (
                <Skeleton
                  key={index}
                  className={`min-w-0 max-w-10 flex-1 md:max-w-14 rounded-t-check rounded-b-foot ${height}`}
                />
              ))}
            </div>
          </div>
        </div>
        <div className="mt-2 flex gap-1.5 pl-12 sm:gap-2.5">
          {BAR_HEIGHTS.map((_, index) => (
            <Skeleton key={index} className="h-3 min-w-0 flex-1 rounded-full" />
          ))}
        </div>
      </div>

      {/* Stat tiles, macro meters, meal consistency */}
      <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-span-4 lg:row-start-2">
        <div className="grid grid-cols-3 gap-2">
          {[0, 1, 2].map((tile) => (
            <Skeleton key={tile} className="h-[74px] rounded-inner" />
          ))}
        </div>
        {[0, 1].map((card) => (
          <div
            key={card}
            className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]"
          >
            <Skeleton className="h-5 w-48 max-w-full rounded-full" />
            <Skeleton className="mt-2 h-4 w-40 max-w-full rounded-full" />
            <div className="mt-4 space-y-4">
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="space-y-1.5">
                  <Skeleton className="h-3.5 w-32 rounded-full" />
                  <Skeleton className="h-[9px] rounded-full" />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Weight trend: input column beside the chart tile */}
      <div className="min-w-0 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px] lg:col-start-1 lg:row-start-4">
        <Skeleton className="h-5 w-40 max-w-full rounded-full" />
        <Skeleton className="mt-2 h-4 w-56 max-w-full rounded-full" />
        <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <div className="min-w-0 space-y-3">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="h-12 rounded-full" />
            <Skeleton className="h-11 w-32 rounded-full" />
          </div>
          <Skeleton className="h-36 rounded-inner" />
        </div>
      </div>

      <Skeleton className="h-24 lg:col-start-1 lg:row-start-5" />
    </div>
  );
}
