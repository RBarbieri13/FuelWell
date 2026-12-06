import Link from "next/link";
import { ArrowUpRight, ClipboardList, Monitor, Smartphone, UserPlus } from "lucide-react";
import { cn } from "@/lib/utils/cn";

// Same chip/frame shapes as the /preview deck so the two review decks stay
// visually interchangeable.
const previewChip =
  "fw-press inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-xs font-bold md:min-h-8";

const previewFrame =
  "flex min-h-[720px] flex-col overflow-hidden rounded-card border border-hairline bg-surface shadow-e2";

export default function NewUserPreviewPage() {
  return (
    <main className="min-h-dvh bg-page text-ink">
      <div className="mx-auto flex min-h-dvh max-w-[1800px] flex-col gap-5 px-4 py-4 sm:px-6 lg:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-card border border-hairline bg-surface px-5 py-4 shadow-e2 md:flex-row md:items-start">
          <div className="min-w-0">
            <span className="mb-3 flex w-fit items-center gap-2 rounded-full bg-mint-block px-3 py-1 text-xs font-bold uppercase tracking-[0.16em] text-primary-800">
              <UserPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
              FuelWell new user preview
            </span>
            <h1 className="font-heading text-[28px] font-medium leading-tight md:text-4xl">
              Signup and intake review deck
            </h1>
            <p className="mt-2 max-w-3xl text-sm font-medium leading-6 text-ink-muted md:text-base">
              This version starts like a brand-new FuelWell user: create a
              preview account, answer the intake questions, review the generated
              plan, and land in the app without creating a real production user.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 md:justify-end">
            <Link
              href="/preview"
              className={cn(previewChip, "bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50")}
            >
              Existing user deck
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            </Link>
            <Link
              href="/signup?preview=new-user"
              className={cn(previewChip, "bg-primary-700 text-white hover:bg-primary-800")}
            >
              Open signup
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            </Link>
          </div>
        </header>

        {/* Ordered because the three panels are sequential steps, not a set of
            peers — the numerals were carrying that alone. */}
        <ol className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {[
            ["1", "Create preview account", "A fake local account path avoids email, OAuth, and production writes."],
            ["2", "Answer intake questions", "Body context, goal pace, nutrition style, food habits, workouts, check-ins, and coach tone."],
            ["3", "Review generated plan", "Calories and macros are calculated before entering the dashboard."],
          ].map(([number, title, body], index, steps) => (
            <li
              key={number}
              className="relative rounded-card border border-hairline bg-surface p-4 shadow-e2"
            >
              {/* Connector reads the three cards as one sequence on wide
                  layouts; hidden once they stack. */}
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className="absolute right-[-0.75rem] top-9 hidden h-px w-3 bg-hairline-strong md:block"
                />
              )}
              {/* Plate size, radius, and body-copy ink all match the /preview
                  deck's panels — the two decks are meant to be read as the
                  same tool in two modes. */}
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-inner bg-mint-block text-sm font-bold tabular-nums text-primary-800">
                  {number}
                </span>
                <div className="min-w-0">
                  <h2 className="font-sans text-base font-bold">{title}</h2>
                  <p className="mt-1 text-sm font-semibold leading-6 text-ink-muted">
                    {body}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ol>

        <section className="grid flex-1 grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_460px]">
          <article className={previewFrame}>
            <div className="flex items-center justify-between gap-3 border-b border-hairline-soft px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-inner bg-mint-block text-primary-700">
                  <Monitor className="h-5 w-5" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <h2 className="font-sans text-sm font-bold sm:truncate">Desktop signup + intake</h2>
                  <p className="text-xs font-semibold sm:truncate text-ink-muted">
                    Full-width first-run experience
                  </p>
                </div>
              </div>
              <Link
                href="/signup?preview=new-user"
                className={cn(previewChip, "hidden bg-primary-700 text-white hover:bg-primary-800 sm:inline-flex")}
              >
                Open
                <ArrowUpRight className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
              </Link>
            </div>
            <iframe
              title="FuelWell new user desktop preview"
              src="/signup?preview=new-user"
              className="min-h-[660px] flex-1 border-0 bg-background"
            />
          </article>

          <article className={previewFrame}>
            <div className="flex items-center justify-between gap-3 border-b border-hairline-soft px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-inner bg-mint-block text-primary-700">
                  <Smartphone className="h-5 w-5" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <h2 className="font-sans text-sm font-bold sm:truncate">Phone signup + intake</h2>
                  <p className="text-xs font-semibold sm:truncate tabular-nums text-ink-muted">
                    375 × 812 first-run viewport
                  </p>
                </div>
              </div>
              {/* Static label, not a control — no hover or pointer affordance. */}
              <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-page px-3 py-1.5 text-xs font-bold text-ink ring-1 ring-inset ring-hairline-strong">
                <ClipboardList className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
                Intake
              </span>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-page p-5">
              <div className="relative">
                <div className="relative rounded-4xl bg-surface p-3 shadow-e2 ring-1 ring-inset ring-hairline-strong">
                  <div className="overflow-hidden rounded-3xl bg-background ring-1 ring-inset ring-hairline">
                    <iframe
                      title="FuelWell new user phone preview"
                      src="/signup?preview=new-user"
                      loading="lazy"
                      className="h-[812px] w-[375px] max-w-full border-0 bg-background"
                    />
                  </div>
                </div>
              </div>
            </div>
          </article>
        </section>

        <footer className="flex flex-col justify-between gap-3 rounded-card border border-hairline bg-surface px-4 py-3 text-xs font-semibold text-ink-muted md:flex-row md:items-center">
          <span className="min-w-0">
            New-user preview uses local browser storage only and does not write
            to production user accounts.
          </span>
          <span className="inline-flex shrink-0 items-center gap-2 text-primary-700">
            <UserPlus className="h-3.5 w-3.5 shrink-0" strokeWidth={2.25} />
            Review route: /preview/new-user
          </span>
        </footer>
      </div>
    </main>
  );
}
