"use client";

/** E6: the user's Coach tool-call audit trail, surfaced under Settings. */

import { useEffect, useState } from "react";
import { History, Wrench } from "lucide-react";
import { ListCard } from "@/components/ui/list-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { calendarDate, deviceTimeZone, formatClockTime, formatDateTime } from "@/lib/calendar-day";

type AuditRow = { tool: string; summary: string | null; ts?: string };

function formatTimestamp(ts: string) {
  const zone = deviceTimeZone();
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return "";
  if (calendarDate(date, zone) === calendarDate(new Date(), zone)) return formatClockTime(date, zone);
  return formatDateTime(date, zone);
}

export function CoachActivity() {
  const [rows, setRows] = useState<AuditRow[] | null>(null);

  useEffect(() => {
    fetch("/api/coach/audit")
      .then((r) => (r.ok ? r.json() : { rows: [] }))
      .then((d) => setRows(d.rows ?? []))
      .catch(() => setRows([]));
  }, []);

  return (
    <div data-testid="coach-activity">
      {rows === null ? (
        // Same geometry as a real row so nothing shifts when the fetch resolves.
        <ListCard aria-busy="true">
          <span className="sr-only" role="status">
            Loading activity…
          </span>
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Skeleton className="size-5 shrink-0 rounded-full" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-32 max-w-full rounded-full" />
                  <Skeleton className="h-3 w-48 max-w-full rounded-full" />
                </div>
              </div>
              <Skeleton className="h-3 w-12 shrink-0 rounded-full" />
            </div>
          ))}
        </ListCard>
      ) : rows.length === 0 ? (
        <EmptyState
          size="inline"
          icon={History}
          title="No Coach actions yet."
          description="Everything Coach does in chat is recorded here."
        />
      ) : (
        <ListCard>
          <ul
            aria-label="Coach action history, most recent first"
            className="fw-rich-scroll max-h-64 divide-y divide-hairline-soft overflow-y-auto"
          >
            {rows.map((row, i) => (
              <li
                key={`${row.tool}-${i}`}
                className="flex min-h-14 items-center justify-between gap-3 px-4 py-3"
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Wrench aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold capitalize leading-snug text-ink">
                      {row.tool.replaceAll("_", " ")}
                    </span>
                    {row.summary && (
                      <span className="mt-0.5 block truncate text-xs text-ink-muted">
                        {row.summary}
                      </span>
                    )}
                  </span>
                </span>
                <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-ink-muted">
                  {row.ts ? formatTimestamp(row.ts) : ""}
                </span>
              </li>
            ))}
          </ul>
        </ListCard>
      )}
    </div>
  );
}
