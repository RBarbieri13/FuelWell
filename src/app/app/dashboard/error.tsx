"use client";

import { DashboardUnavailable } from "./dashboard-unavailable";

export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return <DashboardUnavailable retry={retry} />;
}
