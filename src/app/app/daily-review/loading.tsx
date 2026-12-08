import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-shaped skeleton. Daily review opens with the verdict, the week strip,
 * four figures, the story card, the next move and the disclosure rows; from
 * lg the figures and the energy ledger sit in the right column.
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
        <Skeleton className="mt-2.5 h-4 w-72 max-w-full rounded-full" />
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,8fr)_minmax(0,7fr)] lg:items-start lg:gap-8">
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <Skeleton className="order-1 h-36" />
          <Skeleton className="order-3 h-48" />
          <Skeleton className="order-4 h-32" />
          <Skeleton className="order-5 h-48" />
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <div className="order-2 grid grid-cols-2 gap-3">
            {Array.from({ length: 4 }, (_, tile) => (
              <Skeleton key={tile} className="h-28" />
            ))}
          </div>
          <Skeleton className="order-6 hidden h-[30rem] lg:block" />
        </div>
      </div>
    </div>
  );
}
