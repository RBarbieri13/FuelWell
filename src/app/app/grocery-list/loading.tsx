import { Skeleton } from "@/components/ui/skeleton";

/**
 * Grocery-shaped placeholder: header, summary card, the add pill, then
 * aisle-grouped list cards. Blocking out the aisle headers matters — without
 * them the list reads as one undifferentiated stack and then reorganises
 * itself when the data lands.
 */
export default function GroceryListLoading() {
  return (
    <div className="min-w-0 px-4 pt-2 md:px-9 md:pt-8">
      <Skeleton className="h-9 w-44 rounded-full md:h-11 md:w-56" />
      <Skeleton className="mt-2 h-4 w-64 max-w-full rounded-full" />

      <div className="mt-4 grid min-w-0 gap-4 md:mt-6 md:grid-cols-[minmax(0,1fr)_352px] md:items-start md:gap-x-10 md:gap-y-6">
        <div className="min-w-0 space-y-4">
          <Skeleton className="h-52" />
          <Skeleton className="h-12 rounded-full" />
          <Skeleton className="h-11 rounded-full" />
        </div>

        <div className="min-w-0 space-y-4 max-md:order-last">
          <Skeleton className="h-32" />
          <Skeleton className="h-36" />
        </div>

        <div className="min-w-0 space-y-4 md:col-span-2">
          {Array.from({ length: 3 }, (_, group) => (
            <div key={group}>
              <Skeleton className="mb-2 ml-1 h-3 w-20 rounded-full" />
              <Skeleton className="h-36 md:h-40" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
