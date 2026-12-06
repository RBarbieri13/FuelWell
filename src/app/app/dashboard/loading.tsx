import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the real page and its grid areas: week, header, hero card, next-step
 * block, the day, coach note, then the tiles and score, so nothing jumps when
 * the data lands.
 */
export default function DashboardLoading() {
  return (
    <div
      className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pt-2 pb-6 md:px-8 md:pt-6 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start lg:gap-[18px] lg:px-9 lg:pt-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_340px] lg:[grid-template-areas:'head_week'_'hero_note'_'mint_note'_'day_side'] xl:[grid-template-areas:'head_head_week'_'hero_mint_note'_'day_day_side']"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Loading your dashboard</span>

      <Skeleton className="h-[92px] w-full rounded-card lg:[grid-area:week]" />

      <div className="space-y-2.5 lg:[grid-area:head]">
        <Skeleton className="h-3.5 w-44 rounded-full" />
        <Skeleton className="h-9 w-64 max-w-full rounded-full md:h-11 md:w-96" />
      </div>

      <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5 lg:[grid-area:hero]">
        <div className="flex items-center gap-4">
          <Skeleton className="size-26 shrink-0 rounded-full md:size-31" />
          <div className="flex-1 space-y-2.5">
            <Skeleton className="h-7 w-20 rounded-full" />
            <Skeleton className="h-3.5 w-32 rounded-full" />
            <Skeleton className="h-2 w-full rounded-full" />
            <Skeleton className="h-6 w-40 max-w-full rounded-full" />
          </div>
        </div>
        <Skeleton className="mt-5 h-4 w-full rounded-full" />
      </div>

      <Skeleton className="h-44 rounded-card lg:[grid-area:mint]" />

      <div className="space-y-3 lg:[grid-area:day]">
        <Skeleton className="h-3 w-20 rounded-full" />
        {[1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="mt-4 size-[22px] shrink-0 rounded-full" />
            <Skeleton className="h-[92px] flex-1 rounded-card" />
          </div>
        ))}
        <div className="flex gap-3">
          <Skeleton className="mt-4 size-[22px] shrink-0 rounded-full" />
          <Skeleton className="h-32 flex-1 rounded-card" />
        </div>
      </div>

      <Skeleton className="h-40 rounded-card xl:self-stretch lg:[grid-area:note]" />

      <div className="space-y-3 lg:[grid-area:side]">
        <Skeleton className="h-3 w-28 rounded-full" />
        <div className="grid grid-cols-3 gap-2.5">
          {[0, 1, 2, 3, 4, 5].map((tile) => (
            <Skeleton key={tile} className="h-[84px] rounded-card" />
          ))}
        </div>
        <Skeleton className="h-28 rounded-card" />
      </div>
    </div>
  );
}
