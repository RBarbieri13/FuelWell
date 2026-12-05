import { DashboardRetryButton } from "./dashboard-client";

export function DashboardUnavailable({ retry }: { retry?: () => void }) {
  return (
    <div className="px-4 pt-2 md:px-9 md:pt-8">
      <div className="max-w-2xl">
        <h1 className="type-display text-ink">Today is unavailable</h1>
        <p className="mt-1.5 text-sm leading-normal text-ink-muted" role="alert">
          We could not load your targets and totals, so none are shown. Nothing was changed.
        </p>
        <DashboardRetryButton retry={retry} />
      </div>
    </div>
  );
}
