import Link from "next/link";
import { ArrowUpRight, Smartphone } from "lucide-react";
import { cn } from "@/lib/utils/cn";

// 44px targets, one focus treatment, and one press response shared by all
// three CTAs. fw-press supplies the transition, so no separate duration here.
const previewCta =
  "fw-press inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-bold";

export default function IOSPreviewPage() {
  return (
    // overflow-x, not overflow: the phone frame is a fixed 812px tall, so a
    // blanket overflow-hidden left the bottom of the device unreachable on any
    // laptop-height window.
    <main className="min-h-dvh overflow-x-hidden bg-page text-ink">
      <div className="mx-auto grid min-h-dvh max-w-7xl gap-8 px-5 py-6 lg:grid-cols-[0.8fr_1fr] lg:items-center lg:px-10">
        <section className="flex flex-col justify-center">
          <span className="mb-5 flex h-12 w-12 items-center justify-center rounded-inner bg-mint-block text-primary-700">
            <Smartphone className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
          </span>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary-700">
            FuelWell iOS preview
          </p>
          {/* 6xl is display scale for a marketing hero; this is an internal
              review tool sharing the page with a device frame. */}
          <h1 className="mt-4 max-w-xl font-heading text-4xl font-medium leading-tight md:text-5xl">
            Review the app like it is on a phone.
          </h1>
          <p className="mt-5 max-w-xl text-base font-medium leading-7 text-ink-muted">
            This preview auto-loads a sample user and places the app inside an
            iPhone-sized viewport, so the mobile navigation, dashboard, coach,
            logging, workouts, and progress flows are visible without sign-in.
          </p>
          {/* One primary here; the rest step down to tonal and ghost. */}
          <div className="mt-7 flex flex-wrap gap-2.5">
            <Link href="/preview" className={cn(previewCta, "bg-primary-700 text-white hover:bg-primary-800")}>
              Open review hub
              <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            </Link>
            <Link
              href="/app/dashboard"
              className={cn(previewCta, "bg-surface text-ink ring-1 ring-inset ring-hairline-strong hover:bg-primary-50")}
            >
              Open full browser app
              <ArrowUpRight className="h-4 w-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            </Link>
            <Link
              href="/app/log"
              className={cn(previewCta, "text-primary-700 hover:bg-primary-50")}
            >
              Jump to meal logging
            </Link>
          </div>
        </section>

        <section className="flex items-center justify-center">
          <div className="relative max-w-full">
            <div className="relative max-w-full rounded-4xl bg-surface p-3 shadow-e2 ring-1 ring-inset ring-hairline-strong">
              {/* bg-background matches the app's own canvas, so the frame no
                  longer flashes a mismatched grey while the iframe boots. */}
              <div className="max-w-full overflow-hidden rounded-3xl bg-background ring-1 ring-inset ring-hairline">
                <iframe
                  title="FuelWell iOS app preview"
                  src="/app/dashboard"
                  loading="lazy"
                  className="h-[812px] w-[375px] max-w-full border-0 bg-background"
                />
              </div>
            </div>
            {/* States the frame's real dimensions — the same pair the /preview
                deck labels its phone column with, using a proper multiplication
                sign rather than a letter x. */}
            <p className="mt-4 text-center text-xs font-bold tabular-nums text-ink-muted">
              375 × 812 phone viewport
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
