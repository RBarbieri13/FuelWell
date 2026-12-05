import { Skeleton } from "@/components/ui/skeleton";

/**
 * Grocery-shaped placeholder: title with Past lists, the trip card, the add
 * pill and facet pills, then aisle-grouped rows, with the side column from lg.
 * Blocking out the aisle headers keeps the list from reorganising itself when
 * the data lands.
 */
export default function GroceryListLoading() {
  return (
    <div className="min-w-0 px-4 pt-2 md:px-9 md:pt-8">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-9 w-44 rounded-full md:h-11 md:w-56" />
        <Skeleton className="h-11 w-32 rounded-full" />
      </div>

      <div className="mt-4 grid min-w-0 gap-4 md:mt-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-x-8">
        <div className="min-w-0 space-y-4">
          <Skeleton className="h-48" />
          <Skeleton className="h-[52px] rounded-full" />
          <div className="flex gap-2">
            {Array.from({ length: 3 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-28 rounded-full" />
            ))}
          </div>
          {Array.from({ length: 3 }, (_, group) => (
            <div key={group}>
              <Skeleton className="mb-2 ml-1 h-3 w-20 rounded-full" />
              <Skeleton className="h-36" />
            </div>
          ))}
        </div>
        <Skeleton className="h-40 max-lg:hidden" />
      </div>
    </div>
  );
}
