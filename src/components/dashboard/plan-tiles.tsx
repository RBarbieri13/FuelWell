import Link from "next/link";
import { BookOpen, CalendarDays, ChevronRight, ClipboardList, Dumbbell, TrendingUp, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

const TILES: Array<{ href: string; label: string; icon: LucideIcon }> = [
  { href: "/app/daily-review", label: "Daily review", icon: ClipboardList },
  { href: "/app/meal-plan", label: "Meal plan", icon: CalendarDays },
  { href: "/app/workouts", label: "Workouts", icon: Dumbbell },
  { href: "/app/recipes", label: "Recipes", icon: BookOpen },
  { href: "/app/progress", label: "Progress", icon: TrendingUp },
  { href: "/app/profile", label: "Profile", icon: UserRound },
];

/** TDY-08: the places Today hands off to, as six even tiles. */
export function PlanTiles({ className }: { className?: string }) {
  return (
    <section aria-labelledby="dashboard-plan-review-heading" className={cn("min-w-0", className)}>
      <h2 id="dashboard-plan-review-heading" className="type-eyebrow mb-3 text-primary-700">
        Plan and review
      </h2>
      <ul className="grid grid-cols-3 gap-2.5">
        {TILES.map(({ href, label, icon: Icon }) => (
          <li key={href} className="min-w-0">
            <Link
              href={href}
              className="fw-press flex h-full min-h-[84px] flex-col justify-between gap-3 rounded-card border border-hairline bg-surface p-2.5 transition-colors hover:border-primary-200 min-[360px]:p-3 md:p-3.5"
            >
              <span
                aria-hidden="true"
                className="flex size-9 items-center justify-center rounded-full text-primary-700 ring-1 ring-inset ring-hairline"
              >
                <Icon className="size-[18px]" strokeWidth={2} />
              </span>
              <span className="text-[13px] font-semibold leading-tight text-ink min-[360px]:text-[14px]">{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export type ScoreContributor = { key: string; label: string; status: string; score: number | null; href: string };

/** TDY-12: Health score stays one slim card with three meters (DECISIONS call 7). */
export function ScoreCard({
  healthScore,
  contributors,
  className,
}: {
  healthScore: number | null;
  contributors: ScoreContributor[];
  className?: string;
}) {
  return (
    <section
      aria-labelledby="dashboard-score-heading"
      className={cn("rounded-card border border-hairline bg-surface px-4 py-3 shadow-e2", className)}
    >
      <h2 id="dashboard-score-heading" className="sr-only">
        {"Today's focus"}
      </h2>
      <Link
        href="/app/dashboard/score"
        className="fw-press -mx-2 flex min-h-11 items-center justify-between gap-3 rounded-inner px-2 transition-colors hover:bg-page"
      >
        <span className="text-[15px] font-semibold text-ink">Health score</span>
        <span className="flex items-center gap-1">
          <span className="type-figure text-ink">
            {healthScore ?? "--"}
            <span className="font-sans text-[13px] font-normal text-ink-muted">/100</span>
          </span>
          <ChevronRight aria-hidden="true" className="size-4 text-ink" strokeWidth={2.25} />
        </span>
      </Link>
      <ul className="mt-1.5 grid grid-cols-3 gap-2">
        {contributors.map((contributor) => (
          <li key={contributor.key} className="min-w-0">
            <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-track">
              {contributor.score !== null && (
                <div
                  className="h-full rounded-full bg-primary-500"
                  style={{ width: `${Math.min(Math.max(contributor.score, 0), 100)}%` }}
                />
              )}
            </div>
            <Link
              href={contributor.href}
              className="-mx-1 mt-1 flex min-h-11 flex-col justify-center rounded-inner px-1 py-1 transition-colors hover:bg-page"
            >
              <span className="text-xs font-bold text-ink">
                {contributor.label}
                {contributor.score !== null && <span className="font-normal text-ink-muted"> {contributor.score}</span>}
              </span>
              <span className="text-xs leading-snug text-ink-muted">{contributor.status}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
