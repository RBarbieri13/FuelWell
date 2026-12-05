import { Skeleton } from "@/components/ui/skeleton";

/**
 * Generic route-transition skeleton shaped like the Paper Lagoon page anatomy:
 * H1 and verdict lines on the page background, then a stack of cards. Route
 * loading.tsx files render this so slow navigations show a pending state
 * instead of a frozen previous page.
 */
export function PageSkeleton({ cards = 3, hero = false }: { cards?: number; hero?: boolean }) {
  return (
    <div className="min-h-full">
      <div className="fw-page-inner space-y-4 pb-44 md:space-y-[18px] md:pb-8">
        <div className="space-y-2.5 py-1">
          <Skeleton className="h-9 w-56 max-w-full rounded-full" />
          <Skeleton className="h-4 w-72 max-w-full rounded-full" />
        </div>
        {hero && <Skeleton className="h-44" />}
        {Array.from({ length: hero ? cards - 1 : cards }, (_, i) => (
          <Skeleton key={i} className="h-44" />
        ))}
      </div>
    </div>
  );
}
