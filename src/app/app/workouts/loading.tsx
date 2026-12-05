import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-shaped placeholder: verdict header, the coach-pick mint block, then
 * the two path cards, so the layout does not jump when the content lands.
 */
export default function WorkoutsLoading() {
  return (
    <div className="space-y-5 px-4 pt-2 md:space-y-8 md:px-9 md:pt-8" aria-busy="true">
      <div>
        <Skeleton className="h-9 w-44 rounded-full md:h-11 md:w-56" />
        <Skeleton className="mt-3 h-4 w-60 max-w-full rounded-full" />
        <Skeleton className="mt-2 h-3.5 w-72 max-w-full rounded-full" />
      </div>

      <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_352px] md:items-start md:gap-10">
        <Skeleton className="h-80 md:h-88" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-1 md:gap-4">
          <Skeleton className="h-36 md:h-46" />
          <Skeleton className="h-36 md:h-46" />
        </div>
      </div>

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_352px] md:gap-10">
        <Skeleton className="h-24" />
      </div>
    </div>
  );
}
