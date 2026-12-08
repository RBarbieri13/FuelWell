import { Skeleton } from "@/components/ui/skeleton";

/**
 * Shaped like the Workouts page so nothing jumps when it lands: title and
 * verdict with Library (and Log activity on phone), the Today's movement bar,
 * then This week and the Coach pick, with the Log activity card beside them from lg.
 */
export default function WorkoutsLoading() {
  return (
    <div className="space-y-5 px-4 pt-2 md:space-y-6 md:px-9 md:pt-8" aria-busy="true">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <Skeleton className="h-9 w-44 rounded-full md:h-11 md:w-56" />
          <Skeleton className="mt-3 h-4 w-64 max-w-full rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 md:flex">
          <Skeleton className="h-12 rounded-full md:w-32" />
          <Skeleton className="h-12 rounded-full md:hidden" />
        </div>
      </div>

      <Skeleton className="h-16" />

      <div className="grid min-w-0 gap-5 md:gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5 md:gap-6">
          <Skeleton className="h-36" />
          <Skeleton className="h-80" />
        </div>
        <Skeleton className="hidden h-125 md:block" />
      </div>
    </div>
  );
}
