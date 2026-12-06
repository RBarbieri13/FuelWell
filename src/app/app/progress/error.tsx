"use client";

import { useEffect } from "react";
import { DashboardUnavailable } from "../dashboard/dashboard-unavailable";

export default function ProgressError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return <DashboardUnavailable retry={retry} page="Progress" />;
}
