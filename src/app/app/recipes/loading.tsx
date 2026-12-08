import { Skeleton } from "@/components/ui/skeleton";

/**
 * Mirrors the Recipes layout (RCP-01, RCP-04): header, Left today card, view
 * switch, then facet chips and picture rows on phone, or the filter rail,
 * card grid and detail pane on desktop, so the page does not reflow when
 * data lands.
 */
export default function RecipesLoading() {
  return (
    <div className="flex flex-col gap-4 px-4 pt-2 pb-4 md:gap-5 md:px-9 md:py-8">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <Skeleton className="h-10 w-36 rounded-full md:h-12" />
          <div className="flex items-center gap-3">
            <Skeleton className="hidden h-11 w-[300px] rounded-full md:block" />
            <Skeleton className="h-11 w-40 rounded-full" />
          </div>
        </div>
        <Skeleton className="h-5 w-60 rounded-full" />
      </div>

      <Skeleton className="h-[104px] rounded-card" />
      <Skeleton className="h-11 rounded-full md:hidden" />

      <div className="flex min-w-0 flex-col gap-4 md:grid md:grid-cols-[250px_minmax(0,1fr)] md:items-start md:gap-6 xl:grid-cols-[250px_minmax(0,1fr)_minmax(320px,370px)]">
        <Skeleton className="hidden h-[520px] rounded-card md:block" />
        <div className="flex min-w-0 flex-col gap-4">
          <Skeleton className="h-[46px] rounded-full md:hidden" />
          <div className="flex gap-2 overflow-hidden md:hidden">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-24 shrink-0 rounded-full" />
            ))}
          </div>
          <Skeleton className="h-4 w-28 rounded-full" />
          <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:gap-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="flex overflow-hidden rounded-card border border-hairline bg-surface shadow-e2 md:flex-col">
                <Skeleton className="w-24 shrink-0 self-stretch rounded-none md:aspect-[16/10] md:w-full" />
                <div className="flex min-w-0 flex-1 flex-col gap-2 p-3.5">
                  <Skeleton className="h-5 w-3/4 rounded-full" />
                  <Skeleton className="h-3 w-1/2 rounded-full" />
                  <Skeleton className="h-2 w-2/3 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>
        <Skeleton className="hidden h-[620px] rounded-card xl:block" />
      </div>
    </div>
  );
}
