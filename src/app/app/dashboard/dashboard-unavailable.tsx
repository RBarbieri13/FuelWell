import Link from "next/link";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { cn } from "@/lib/utils/cn";
import { DashboardRetryButton } from "./dashboard-client";

/**
 * A read failed, so no target or total is shown (no number at all, rather
 * than a wrong one). Same shape as the app error screen; `page` names the
 * screen that failed.
 */
export function DashboardUnavailable({ retry, page = "Today" }: { retry?: () => void; page?: string }) {
  return (
    <div className="px-4 pt-4 md:px-9 md:pt-10">
      <div className="max-w-xl">
        <p className="type-eyebrow text-primary-700">Not loaded</p>
        <h1 className="type-display mt-2 text-ink">{page} is unavailable</h1>
        <p className="mt-2 text-[15px] leading-normal text-ink-muted" role="alert">
          We could not load your targets and totals, so none are shown. Nothing was changed.
        </p>
        <div className="mt-5 flex flex-col gap-2.5 md:flex-row">
          <DashboardRetryButton retry={retry} />
          {page !== "Today" && (
            <Link
              href="/app/dashboard"
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.lg, "w-full md:w-auto md:px-8")}
            >
              Back to Today
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
