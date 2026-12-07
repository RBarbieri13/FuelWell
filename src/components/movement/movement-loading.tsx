import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors MovementPage: title, three-way switch, then the view's first blocks. */
export function MovementLoading() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:gap-5 md:px-9 md:py-8" aria-busy="true">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <Skeleton className="h-9 w-56 rounded-full md:h-11 md:w-72" />
        <Skeleton className="h-[52px] w-full rounded-full md:w-[420px]" />
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-3 lg:gap-5">
        <Skeleton className="h-80 rounded-card" />
        <Skeleton className="h-64 rounded-card" />
        <Skeleton className="h-64 rounded-card" />
      </div>
    </div>
  );
}
