import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the Activity route: verdict header, then the mint decisions block,
 * the day timeline and the movement card on the left; stat tiles, fuel timing
 * and the data note in the 352px column on desktop.
 */
export default function ActivityLoading() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:gap-6 md:px-9 md:py-8" aria-busy="true">
      <div>
        <Skeleton className="h-9 w-40 rounded-full md:h-11 md:w-52" />
        <Skeleton className="mt-2 h-4 w-56 max-w-full rounded-full" />
        <Skeleton className="mt-3 h-5 w-72 max-w-full rounded-full" />
        <Skeleton className="mt-2 h-4 w-full max-w-[680px] rounded-full" />
      </div>

      <div className="grid min-w-0 gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <Skeleton className="h-80 rounded-card" />
          <div>
            <Skeleton className="h-6 w-48 rounded-full" />
            <div className="relative mt-4 space-y-3 pl-[34px] md:pl-10">
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-24 rounded-card" />
              ))}
            </div>
          </div>
          <Skeleton className="h-56 rounded-card" />
        </div>
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((tile) => (
              <Skeleton key={tile} className="h-32 rounded-inner" />
            ))}
          </div>
          <Skeleton className="h-60 rounded-card" />
          <Skeleton className="h-36 rounded-card" />
        </div>
      </div>
    </div>
  );
}
