import { Skeleton } from "@/components/ui/skeleton";

/**
 * Route-shaped pending state matching SettingsClient: header, phone section
 * picker, account card + Garmin card, then paired list cards and the health
 * profile card, so the layout does not shift when the real content resolves.
 */
export default function SettingsLoading() {
  return (
    <div className="space-y-4 px-4 pt-2 md:space-y-6 md:px-9 md:pt-8">
      <div>
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Skeleton className="h-9 w-40 rounded-full md:h-11" />
            <Skeleton className="mt-2 h-4 w-80 max-w-full rounded-full" />
          </div>
          <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
        </div>
        <Skeleton className="mt-3 h-12 rounded-full md:hidden" />
      </div>

      <section className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_352px] lg:gap-6">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </section>

      <section className="grid min-w-0 gap-4 lg:grid-cols-2 lg:gap-6">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="min-w-0">
            <Skeleton className="mb-2.5 h-3 w-24 rounded-full" />
            <Skeleton className="h-36" />
          </div>
        ))}
      </section>

      <div className="min-w-0">
        <Skeleton className="mb-2.5 h-3 w-28 rounded-full" />
        <Skeleton className="h-96" />
      </div>
    </div>
  );
}
