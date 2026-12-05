import { Skeleton } from "@/components/ui/skeleton";

/**
 * Chat-shaped route skeleton. It mirrors the loaded Coach column (header with
 * the New chat pill, the mint welcome, the two-column tiles and the composer
 * pill) so the swap lands on the same silhouette instead of reflowing.
 */
export default function CoachLoading() {
  return (
    <div className="fw-coach-page flex h-full flex-col" aria-busy="true">
      <p role="status" className="sr-only">
        Loading Coach
      </p>

      <div className="px-4 pt-2 pb-3 md:px-9 md:pt-8 md:pb-4">
        <div className="mx-auto flex max-w-3xl items-end justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-2.5">
            <Skeleton className="h-8 w-32 rounded-full md:h-10" />
            <Skeleton className="h-3.5 w-64 max-w-full rounded-full" />
          </div>
          <Skeleton className="h-9 w-28 shrink-0 rounded-full" />
        </div>
      </div>

      <div className="min-w-0 flex-1 overflow-hidden px-4 pt-2 md:px-9">
        <div className="mx-auto w-full min-w-0 max-w-3xl space-y-4">
          <div className="space-y-3 rounded-card border border-mint-line bg-mint-block p-4 md:p-[18px]">
            <Skeleton className="h-3 w-24 rounded-full" />
            <Skeleton className="h-5 w-4/5 rounded-full" />
            <div className="flex gap-1.5 pt-1">
              <Skeleton className="h-8 w-28 rounded-full" />
              <Skeleton className="h-8 w-32 rounded-full" />
            </div>
            <Skeleton className="h-11 w-44 rounded-full" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {["a", "b", "c", "d"].map((key) => (
              <div key={key} className="space-y-2 rounded-card border border-hairline bg-surface p-3.5 shadow-e2">
                <Skeleton className="size-8 rounded-full" />
                <Skeleton className="h-4 w-4/5 rounded-full" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="px-3 pt-1 pb-3 md:px-9 md:pb-6">
        <div className="mx-auto flex max-w-3xl items-center gap-2 rounded-full bg-surface p-1.5 shadow-composer ring-1 ring-inset ring-hairline-strong">
          <Skeleton className="size-10 shrink-0 rounded-full" />
          <Skeleton className="h-4 min-w-0 flex-1 rounded-full" />
          <Skeleton className="size-10 shrink-0 rounded-full" />
        </div>
      </div>
    </div>
  );
}
