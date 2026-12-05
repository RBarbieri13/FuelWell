import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-shaped pending state that mirrors ProfileClient: header, account card
 * with its three tiles, the targets card with four stat tiles, then body
 * context and account actions (the 352px column on desktop).
 */
export default function ProfileLoading() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:gap-6 md:px-9 md:py-8" aria-busy="true">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <Skeleton className="h-9 w-36 rounded-full md:h-11 md:w-44" />
          <Skeleton className="mt-2 h-4 w-72 max-w-full rounded-full" />
        </div>
        <Skeleton className="h-11 w-28 shrink-0 rounded-full md:h-9" />
      </div>

      <div className="grid min-w-0 gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
            <div className="flex items-start gap-3.5">
              <Skeleton className="size-12 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1">
                <Skeleton className="h-3 w-28 rounded-full" />
                <Skeleton className="mt-2.5 h-7 w-48 max-w-full rounded-full" />
                <Skeleton className="mt-2 h-4 w-40 max-w-full rounded-full" />
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[0, 1, 2].map((tile) => (
                <Skeleton key={tile} className="h-16 rounded-inner" />
              ))}
            </div>
          </div>
          <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
            <Skeleton className="h-5 w-36 rounded-full" />
            <Skeleton className="mt-2 h-4 w-full max-w-sm rounded-full" />
            <div className="mt-4 grid grid-cols-2 gap-2">
              {[0, 1, 2, 3].map((tile) => (
                <Skeleton key={tile} className="h-[76px] rounded-inner" />
              ))}
            </div>
            <Skeleton className="mt-2 h-20 rounded-inner" />
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Skeleton className="h-11 flex-1 rounded-full" />
              <Skeleton className="h-11 flex-1 rounded-full" />
            </div>
          </div>
        </div>
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <div>
            <Skeleton className="h-6 w-36 rounded-full" />
            <Skeleton className="mt-3 h-56 rounded-card" />
          </div>
          <Skeleton className="h-28 rounded-card" />
        </div>
      </div>
    </div>
  );
}
