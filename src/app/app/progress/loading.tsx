import { Skeleton } from "@/components/ui/skeleton";

const BAR_HEIGHTS = ["h-[62%]", "h-[84%]", "h-[71%]", "h-[96%]", "h-[58%]", "h-[79%]", "h-[40%]"];

/**
 * Route-shaped skeleton in the real page's grid areas (header and range,
 * weight verdict, weight card, logging calendar, milestones, body tiles,
 * calories chart, links), so the page settles instead of reflowing.
 */
export default function ProgressLoading() {
  return (
    <div
      className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-2 pb-6 md:px-8 md:pt-6 lg:grid lg:max-w-none lg:grid-cols-2 lg:items-start lg:gap-[18px] lg:px-9 lg:pt-8 lg:[grid-template-areas:'head_head'_'mint_weight'_'cal_miles'_'body_body'_'chart_chart'_'links_links'] xl:grid-cols-3 xl:[grid-template-areas:'head_head_head'_'mint_weight_weight'_'cal_miles_body'_'chart_chart_links']"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Loading your progress</span>

      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between lg:[grid-area:head]">
        <Skeleton className="h-9 w-40 rounded-full md:h-11" />
        <Skeleton className="h-[46px] w-full rounded-full md:w-[340px]" />
      </div>

      <Skeleton className="h-48 rounded-card lg:self-stretch lg:[grid-area:mint]" />

      <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5 lg:[grid-area:weight]">
        <Skeleton className="h-5 w-20 rounded-full" />
        <Skeleton className="mt-3 h-8 w-56 max-w-full rounded-full" />
        <Skeleton className="mt-5 h-[150px] w-full rounded-inner" />
      </div>

      <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5 lg:[grid-area:cal]">
        <Skeleton className="h-5 w-24 rounded-full" />
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {Array.from({ length: 35 }, (_, index) => (
            <Skeleton key={index} className="aspect-square rounded-[9px]" />
          ))}
        </div>
      </div>

      <div className="space-y-3 lg:[grid-area:miles]">
        <Skeleton className="h-3 w-24 rounded-full" />
        <Skeleton className="h-52 rounded-card" />
      </div>

      <div className="space-y-3 lg:[grid-area:body]">
        <Skeleton className="h-3 w-16 rounded-full" />
        <div className="grid grid-cols-2 gap-2.5">
          {[0, 1, 2, 3].map((tile) => (
            <Skeleton key={tile} className="h-36 rounded-card" />
          ))}
        </div>
      </div>

      <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5 lg:[grid-area:chart]">
        <Skeleton className="h-5 w-40 rounded-full" />
        <div className="mt-5 flex h-42 items-end gap-1.5 border-b border-hairline-strong md:gap-3">
          {BAR_HEIGHTS.map((height, index) => (
            <Skeleton key={index} className={`min-w-0 flex-1 rounded-t-[8px] rounded-b-none ${height}`} />
          ))}
        </div>
      </div>

      <Skeleton className="h-32 rounded-card lg:[grid-area:links]" />
    </div>
  );
}
