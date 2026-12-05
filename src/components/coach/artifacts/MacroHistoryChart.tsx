"use client";

import { BarChart3, ChartColumn } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CardHead } from "./card-family";

type MacroHistoryDay = {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  source: "logged" | "sample";
};

type MacroHistoryArtifact = ArtifactSpec & {
  window: string;
  series: MacroHistoryDay[];
  targets?: { calories: number; protein: number; carbs: number; fat: number };
  sample?: boolean;
};

// Macro colors from the FW.zip Lagoon & Coral design system.
const COLORS = {
  protein: "var(--color-macro-protein)",
  carbs: "var(--color-macro-carbs)",
  fat: "var(--color-macro-fat)",
} as const;

const MACROS = ["protein", "carbs", "fat"] as const;

const VIEW_W = 320;
const VIEW_H = 120;

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** "2026-07-15" -> "Jul 15". Parsed by hand so SSR and client agree exactly. */
function shortDate(value: string): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!parts) return value ?? "";
  return `${MONTHS[Number(parts[2]) - 1] ?? ""} ${Number(parts[3])}`.trim();
}

export function MacroHistoryChart({ artifact, onAction }: ArtifactCardProps<MacroHistoryArtifact>) {
  const series = artifact.series ?? [];

  if (series.length === 0) {
    return (
      <Card padding="sm">
        <CardHead icon={ChartColumn} eyebrow="Macro history" />
        <EmptyState
          size="inline"
          icon={BarChart3}
          title="No history to chart yet"
          description="Log a day of meals and the macro split starts building here."
        />
      </Card>
    );
  }

  const totalsPerDay = series.map((d) => d.protein + d.carbs + d.fat);
  const maxGrams = Math.max(...totalsPerDay, 1);
  const gapClass = series.length > 14 ? "gap-px" : series.length > 7 ? "gap-1" : "gap-2.5";

  // Every average is computed from logged days only. Sample days stay on the
  // chart (hatched and faded) but folding them into a mean would print
  // synthesized intake as a headline fact.
  const loggedDays = series.filter((d) => d.source !== "sample");
  const hasSample = loggedDays.length !== series.length;
  const hasAvg = loggedDays.length > 0;
  const meanOf = (key: "calories" | "protein" | "carbs" | "fat") =>
    hasAvg ? Math.round(loggedDays.reduce((s, d) => s + d[key], 0) / loggedDays.length) : 0;
  const avgGrams = hasAvg
    ? loggedDays.reduce((sum, d) => sum + d.protein + d.carbs + d.fat, 0) / loggedDays.length
    : 0;
  const avgY = VIEW_H - (avgGrams / maxGrams) * VIEW_H;
  const avgCalories = meanOf("calories");
  const avgByMacro = {
    protein: meanOf("protein"),
    carbs: meanOf("carbs"),
    fat: meanOf("fat"),
  } as const;
  // When sample days are present the averages describe a subset, so every
  // readout says so rather than leaning on the footnote.
  const avgWord = hasSample ? "logged avg" : "avg";

  const summary = hasAvg
    ? `Macro history, last ${artifact.window}: ${series.length} days charted. ` +
      `Across ${loggedDays.length} logged ${loggedDays.length === 1 ? "day" : "days"}, average ${avgCalories} kcal per day, ` +
      `${avgByMacro.protein} g protein, ${avgByMacro.carbs} g carbs, ${avgByMacro.fat} g fat. ` +
      `Highest day totalled ${Math.round(maxGrams)} g of macros.` +
      (hasSample ? " Sample days are charted but excluded from the averages." : "")
    : `Macro history, last ${artifact.window}: ${series.length} sample days charted and no logged intake yet, so no averages are shown. ` +
      `Highest day totalled ${Math.round(maxGrams)} g of macros.`;

  return (
    <Card padding="sm">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="min-w-0">
          <CardHead icon={ChartColumn} eyebrow="Macro history" />
          <p className="mt-1 text-sm leading-normal text-ink-muted">
            {hasAvg
              ? `${hasSample ? "Logged-day avg" : "Avg"} ${Math.round(avgGrams)} g of macros · ${avgCalories} kcal per day`
              : "Sample days only — nothing logged yet to average"}
          </p>
        </div>
        {artifact.window && (
          <Badge variant="neutral" size="sm" className="shrink-0">
            {artifact.window}
          </Badge>
        )}
      </div>

      <button
        type="button"
        aria-label="Explain the macro split"
        onClick={() =>
          onAction({ kind: "invoke_tool", name: "explain_metric", input: { metric: "macro_split" } })
        }
        className="fw-press mt-3 block w-full rounded-inner px-1 pb-1 pt-2.5 text-left transition-colors hover:bg-page"
      >
        <span className="relative block animate-in fade-in duration-500 ease-out-soft">
          {/* Left gutter carries the value axis; without it the bars are decoration. */}
          <span className="relative block h-[168px] pl-9">
            <span className="relative block size-full">
              <svg
                viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
                className="absolute inset-0 size-full"
                role="img"
                aria-label={summary}
                preserveAspectRatio="none"
              >
                <line
                  x1="0"
                  y1={VIEW_H / 2}
                  x2={VIEW_W}
                  y2={VIEW_H / 2}
                  stroke="var(--color-hairline)"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
                <line
                  x1="0"
                  y1={VIEW_H}
                  x2={VIEW_W}
                  y2={VIEW_H}
                  stroke="var(--color-hairline-strong)"
                  strokeWidth="1"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              <span aria-hidden="true" className={`absolute inset-0 flex items-end ${gapClass}`}>
                {series.map((d, i) => {
                  const total = totalsPerDay[i];
                  const isSample = d.source === "sample";
                  return (
                    // Full-column title band: thin bars are almost impossible to
                    // hover for their own tooltip.
                    <span
                      key={d.date}
                      title={`${shortDate(d.date)}: ${Math.round(d.protein)} g protein, ${Math.round(d.carbs)} g carbs, ${Math.round(d.fat)} g fat · ${Math.round(d.calories)} kcal${isSample ? " (sample)" : ""}`}
                      className="flex h-full min-w-0 flex-1 items-end"
                    >
                      {total > 0 && (
                        <span
                          className={`relative block w-full overflow-hidden rounded-t-check rounded-b-foot ${isSample ? "opacity-55" : ""}`}
                          style={{ height: `${(total / maxGrams) * 100}%` }}
                        >
                          <svg
                            viewBox={`0 0 1 ${total}`}
                            preserveAspectRatio="none"
                            className="block size-full"
                          >
                            <rect x="0" y={d.fat + d.carbs} width="1" height={d.protein} fill={COLORS.protein} />
                            <rect x="0" y={d.fat} width="1" height={d.carbs} fill={COLORS.carbs} />
                            <rect x="0" y="0" width="1" height={d.fat} fill={COLORS.fat} />
                          </svg>
                          {/* Sample days are hatched as well as faded — opacity
                              alone is ambiguous once bars get thin. */}
                          {isSample && (
                            <span className="absolute inset-0 bg-[repeating-linear-gradient(45deg,var(--color-surface)_0_1.5px,transparent_1.5px_5px)] opacity-75" />
                          )}
                        </span>
                      )}
                    </span>
                  );
                })}
              </span>

              {/* Average across the logged days — the comparison line. Absent
                  entirely when there is nothing logged to average. */}
              {hasAvg && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-primary-300"
                  style={{ top: `${(avgY / VIEW_H) * 100}%` }}
                />
              )}
            </span>
          </span>

          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 -translate-y-1/2 text-[11px] text-ink-muted"
          >
            {`${Math.round(maxGrams)}g`}
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 text-[11px] text-ink-muted"
          >
            {`${Math.round(maxGrams / 2)}g`}
          </span>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 translate-y-1/2 text-[11px] text-ink-muted"
          >
            0
          </span>
          {hasAvg && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 max-w-[60%] -translate-y-1/2 truncate rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-primary-700 shadow-e1"
              style={{ top: `${(avgY / VIEW_H) * 100}%` }}
            >
              {`${avgWord} ${Math.round(avgGrams)}g`}
            </span>
          )}
        </span>

        <span className="mt-1.5 flex items-baseline justify-between gap-3 pl-9 text-[11px] text-ink-muted">
          <span className="min-w-0 truncate">{shortDate(series[0].date)}</span>
          <span className="min-w-0 truncate text-right">
            {shortDate(series[series.length - 1].date)}
          </span>
        </span>
      </button>

      {/* Legend doubles as the per-macro average readout, so the colours are
          tied to a number instead of only to a name. */}
      {/* Three tiles need about 17rem; narrower (320px phones) they become rows
          so "Protein" and "logged avg" are not cut. */}
      <div className="@container mt-3">
        <dl className="grid grid-cols-1 gap-2 @min-[17rem]:grid-cols-3">
          {MACROS.map((m) => (
            <div
              key={m}
              className="flex min-w-0 items-center justify-between gap-3 rounded-inner bg-page px-2.5 py-2 @min-[17rem]:block"
            >
              <dt className="flex min-w-0 items-center gap-1.5 text-xs font-semibold capitalize text-ink-muted">
                <span
                  aria-hidden="true"
                  className="inline-block size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: COLORS[m] }}
                />
                <span className="truncate">{m}</span>
              </dt>
              <dd className="text-right @min-[17rem]:mt-1 @min-[17rem]:text-left">
                <span className="type-figure block truncate text-[19px] text-ink">
                  {hasAvg ? `${avgByMacro[m]}g` : "—"}
                </span>
                <span className="mt-0.5 block truncate text-xs text-ink-muted">
                  {hasAvg ? avgWord : "no logged days"}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {hasSample && (
        <p className="mt-2.5 flex items-center gap-2 text-xs text-ink-muted">
          <span
            aria-hidden="true"
            className="inline-block h-2.5 w-4 shrink-0 rounded-full bg-[repeating-linear-gradient(45deg,var(--color-hairline-strong)_0_2px,var(--color-surface-muted)_2px_5px)] ring-1 ring-inset ring-hairline-strong"
          />
          <span className="min-w-0">
            Hatched, faded days are sample data — averages count logged days only.
          </span>
        </p>
      )}

      {artifact.sample && (
        <p className="mt-1 text-xs text-ink-muted">
          Past days are sample data; today is your logged intake.
        </p>
      )}
    </Card>
  );
}
