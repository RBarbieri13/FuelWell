import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-shaped pending state matching SettingsClient: the title, search and
 * grouped section lists, with the open section beside them from lg, so the
 * layout does not shift when the real content resolves.
 */
export default function SettingsLoading() {
  return (
    <div className="px-4 pt-2 md:px-9 md:pt-8" aria-busy="true">
      <div className="grid min-w-0 gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-10">
        <div className="min-w-0 space-y-5">
          <Skeleton className="h-9 w-40 rounded-full md:h-11" />
          <Skeleton className="h-12 rounded-full" />
          <Skeleton className="h-21 rounded-card lg:hidden" />
          {[3, 3, 4].map((rows, group) => (
            <div key={group}>
              <Skeleton className="mb-2 h-3 w-16 rounded-full" />
              <Skeleton className={rows === 4 ? "h-56 rounded-card" : "h-42 rounded-card"} />
            </div>
          ))}
        </div>
        <div className="hidden min-w-0 lg:block">
          <Skeleton className="h-3 w-12 rounded-full" />
          <Skeleton className="mt-2 h-10 w-64 rounded-full" />
          <Skeleton className="mt-3 h-4 w-80 max-w-full rounded-full" />
          <Skeleton className="mt-5 h-28 rounded-card" />
          <Skeleton className="mt-4 h-40 rounded-card" />
        </div>
      </div>
    </div>
  );
}
