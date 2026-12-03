import { Card } from "@/components/ui/card";
import { DashboardRetryButton } from "./dashboard-client";

export function DashboardUnavailable({ retry }: { retry?: () => void }) {
  return (
    <div className="fw-app-surface min-h-full">
      <main className="fw-page-inner py-8">
        <Card className="mx-auto max-w-2xl p-6 text-center md:p-10">
          <h1 className="fw-heading text-xl md:text-2xl">Today is unavailable</h1>
          <p className="fw-muted mx-auto mt-2 max-w-md text-sm md:text-base" role="alert">
            We could not load your targets and totals, so none are shown. Nothing was changed.
          </p>
          <DashboardRetryButton retry={retry} />
        </Card>
      </main>
    </div>
  );
}
