import { Skeleton } from "@/components/ui/skeleton";

export default function DashboardLoading() {
  return (
    <div
      className="flex flex-col gap-4 px-4 pt-2 md:grid md:grid-cols-[minmax(0,1fr)_352px] md:items-start md:gap-10 md:px-9 md:pt-8"
      role="status"
      aria-busy="true"
    >
      <span className="sr-only">Loading your dashboard</span>

      {/* Mirrors the real page: week strip, verdict header, fuel card, then the
          day timeline on phone; header + timeline left, week + cards right on
          desktop, so the layout does not jump when the data lands. */}
      <div className="contents md:flex md:min-w-0 md:flex-col md:gap-5">
        <div className="order-2 space-y-2.5 md:order-none">
          <Skeleton className="h-3.5 w-36 rounded-full" />
          <Skeleton className="h-9 w-64 max-w-full rounded-full md:h-11 md:w-96" />
          <Skeleton className="h-4 w-72 max-w-full rounded-full" />
          <Skeleton className="h-3.5 w-80 max-w-full rounded-full" />
        </div>
        <div className="order-5 space-y-3 md:order-none">
          <Skeleton className="h-3 w-20 rounded-full" />
          {[1, 2].map((i) => (
            <div key={i} className="flex gap-3">
              <Skeleton className="mt-4 size-[22px] shrink-0 rounded-full" />
              <Skeleton className="h-[84px] flex-1 rounded-card md:h-[70px]" />
            </div>
          ))}
          <div className="flex gap-3">
            <Skeleton className="mt-4 size-[22px] shrink-0 rounded-full" />
            <Skeleton className="h-36 flex-1 rounded-card" />
          </div>
        </div>
      </div>

      <div className="contents md:flex md:min-w-0 md:flex-col md:gap-4">
        <Skeleton className="order-1 h-12 w-full rounded-full md:order-none" />
        <div className="order-4 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:order-none md:p-[22px]">
          <div className="flex items-center gap-4">
            <Skeleton className="size-28 shrink-0 rounded-full md:size-33" />
            <div className="flex-1 space-y-2.5">
              <Skeleton className="h-3.5 w-20 rounded-full" />
              <Skeleton className="h-3.5 w-24 rounded-full" />
              <Skeleton className="h-3.5 w-32 rounded-full" />
            </div>
          </div>
          <div className="mt-[18px] space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-1.5">
                <Skeleton className="h-3 w-full rounded-full" />
                <Skeleton className="h-[9px] w-full rounded-full" />
              </div>
            ))}
          </div>
          <Skeleton className="mt-4 h-11 w-full rounded-full" />
        </div>
        <Skeleton className="order-7 h-28 rounded-card md:order-none" />
      </div>
    </div>
  );
}
