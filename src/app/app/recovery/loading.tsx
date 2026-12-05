import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the Recovery route: verdict header, then the mint next-actions
 * block, the readiness card with its ring, the checklist list card and the
 * soreness tiles on the left; signal tiles and the note in the 352px column.
 */
export default function RecoveryLoading() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:gap-6 md:px-9 md:py-8" aria-busy="true">
      <div>
        <Skeleton className="h-9 w-44 rounded-full md:h-11 md:w-56" />
        <Skeleton className="mt-2 h-4 w-72 max-w-full rounded-full" />
        <Skeleton className="mt-3 h-5 w-56 max-w-full rounded-full" />
        <Skeleton className="mt-2 h-4 w-full max-w-[680px] rounded-full" />
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <Skeleton className="h-96 rounded-card" />
          <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
            <Skeleton className="h-5 w-48 rounded-full" />
            <Skeleton className="mt-2 h-4 w-64 max-w-full rounded-full" />
            <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
              <Skeleton className="size-28 shrink-0 rounded-full md:size-33" />
              <div className="w-full min-w-0 flex-1 space-y-4">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="space-y-1.5">
                    <Skeleton className="h-4 w-32 rounded-full" />
                    <Skeleton className="h-[9px] w-full rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div>
            <Skeleton className="h-6 w-48 rounded-full" />
            <Skeleton className="mt-3 h-64 rounded-card" />
          </div>
          <Skeleton className="h-72 rounded-card" />
        </div>
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((tile) => (
              <Skeleton key={tile} className="h-32 rounded-inner" />
            ))}
          </div>
          <Skeleton className="h-36 rounded-card" />
        </div>
      </div>
    </div>
  );
}
