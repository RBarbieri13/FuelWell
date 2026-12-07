"use client";

import { Minus, Scale, TrendingDown, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ArtifactSpec } from "@/lib/coach/types";
import { useUnits } from "@/components/settings/use-units";
import { weightUnitFor } from "@/lib/progress-view";
import type { ArtifactCardProps } from "./contract";
import { CardHead } from "./card-family";
import { kgIn } from "./weight-label";

type WeightTrendArtifact = ArtifactSpec & {
  series: Array<{ date: string; weightKg: number }>;
  delta: number | null;
  insufficient: boolean;
};

const VIEW_W = 280;
const VIEW_H = 64;
const PAD = 8;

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

export function WeightTrendSpark({ artifact }: ArtifactCardProps<WeightTrendArtifact>) {
  const series = artifact.series ?? [];
  const unit = weightUnitFor(useUnits().units);
  const show = (kg: number) => kgIn(unit, kg).toFixed(1);

  if (artifact.insufficient || series.length < 2) {
    return (
      <Card padding="sm" className="max-w-full">
        <CardHead icon={Scale} eyebrow="Weight" />
        <EmptyState
          size="inline"
          icon={Scale}
          title="Not enough weigh-ins yet"
          description="Log one and check back — the trend line needs two readings."
          className="mt-3"
        />
      </Card>
    );
  }

  const weights = series.map((e) => e.weightKg);
  const min = Math.min(...weights);
  const max = Math.max(...weights);
  const range = max - min;
  // A perfectly flat series has no range to normalise against; park it on the
  // centre line instead of pinning every reading to the floor of the chart.
  const isFlatBand = range < 0.0001;

  const coords = series.map((entry, i) => ({
    x: PAD + (i / (series.length - 1)) * (VIEW_W - PAD * 2),
    y: isFlatBand
      ? VIEW_H / 2
      : PAD + (1 - (entry.weightKg - min) / range) * (VIEW_H - PAD * 2),
  }));
  const points = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const areaPath = `M ${points.split(" ").join(" L ")} L ${(VIEW_W - PAD).toFixed(1)},${VIEW_H} L ${PAD.toFixed(1)},${VIEW_H} Z`;
  const firstPoint = coords[0];
  const lastPoint = coords[coords.length - 1];

  // Measured between the two readings as shown, so the change always matches the figures beside it.
  const first = show(series[0].weightKg);
  const latest = show(series[series.length - 1].weightKg);
  const low = show(min);
  const high = show(max);
  const deltaShown = (Number(latest) - Number(first)).toFixed(1);
  const deltaValue = Number(deltaShown);
  const deltaLabel = `${deltaValue > 0 ? "+" : ""}${deltaShown} ${unit}`;
  const absDelta = Math.abs(deltaValue).toFixed(1);

  const gaining = deltaValue > 0;
  const flat = deltaValue === 0;
  const TrendIcon = flat ? Minus : gaining ? TrendingUp : TrendingDown;
  // Up or down is not good or bad without the goal, so the line keeps one colour and the badge
  // carries the direction in a neutral role.
  const lineColor = flat ? "var(--color-ink-subtle)" : "var(--color-primary-500)";
  const markerClass = flat ? "bg-ink-subtle" : "bg-primary-600";
  const directionWord = flat ? "flat" : gaining ? "up" : "down";
  // Individual readings only get their own dot while they stay legible.
  const showPoints = series.length <= 12;

  return (
    <Card padding="sm" className="max-w-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <CardHead icon={Scale} eyebrow="Weight" />
          <p className="mt-1 text-sm leading-normal text-ink-muted">
            {`${series.length} weigh-ins · ${low}–${high} ${unit} range`}
          </p>
        </div>
        <Badge variant="neutral" className="mt-0.5 shrink-0">
          <TrendIcon className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
          {deltaLabel}
        </Badge>
      </div>

      <p className="mt-3 flex flex-wrap items-baseline gap-x-1.5">
        <span className="type-figure text-[26px] text-ink">{latest}</span>
        <span className="text-xs font-semibold text-ink-muted">{unit} latest</span>
        <span className="text-xs text-ink-muted">
          {flat
            ? `· no change since ${shortDate(series[0].date)}`
            : `· ${directionWord} ${absDelta} ${unit} since ${shortDate(series[0].date)}`}
        </span>
      </p>

      <div className="relative mt-3 h-16 w-full animate-in fade-in duration-500 ease-out-soft pr-10">
        {/* Right gutter holds the value axis, so the endpoint marker and the
            scale labels can never sit on top of each other. */}
        <div className="relative h-full w-full">
          <svg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            className="h-full w-full"
            role="img"
            aria-label={`Weight trend over ${series.length} weigh-ins, from ${first} ${unit} on ${shortDate(series[0].date)} to ${latest} ${unit} on ${shortDate(series[series.length - 1].date)}, trending ${directionWord} by ${absDelta} ${unit}. Range ${low} to ${high} ${unit}.`}
            preserveAspectRatio="none"
          >
            {/* High / low gridlines — a trend line means nothing without its band. */}
            <line
              x1="0"
              y1={PAD}
              x2={VIEW_W}
              y2={PAD}
              stroke="var(--color-hairline-strong)"
              strokeWidth="1"
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
            />
            <line
              x1="0"
              y1={VIEW_H - PAD}
              x2={VIEW_W}
              y2={VIEW_H - PAD}
              stroke="var(--color-hairline-strong)"
              strokeWidth="1"
              strokeDasharray="3 5"
              vectorEffect="non-scaling-stroke"
            />

            {/* Starting weight is the baseline every later reading is judged
                against, so it gets a real reference line. */}
            <line
              x1="0"
              y1={firstPoint.y}
              x2={VIEW_W}
              y2={firstPoint.y}
              stroke="var(--color-ink-subtle)"
              strokeWidth="1"
              strokeDasharray="2 4"
              vectorEffect="non-scaling-stroke"
            />

            <path d={areaPath} fill={lineColor} fillOpacity="0.1" stroke="none" />
            <polyline
              points={points}
              fill="none"
              stroke={lineColor}
              strokeWidth="2.25"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>

          {/* Reading markers are positioned in HTML: the non-uniform SVG scale
              would squash in-chart circles into ellipses. */}
          {showPoints &&
            coords.slice(0, -1).map((c, i) => (
              <span
                key={series[i].date}
                aria-hidden="true"
                title={`${show(series[i].weightKg)} ${unit} · ${shortDate(series[i].date)}`}
                className="absolute h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-surface ring-[1.5px] ring-ink-subtle"
                style={{
                  left: `${(c.x / VIEW_W) * 100}%`,
                  top: `${(c.y / VIEW_H) * 100}%`,
                }}
              />
            ))}
          <span
            aria-hidden="true"
            className={`absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-surface ${markerClass}`}
            style={{
              left: `${(lastPoint.x / VIEW_W) * 100}%`,
              top: `${(lastPoint.y / VIEW_H) * 100}%`,
            }}
          />
        </div>

        {isFlatBand ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-xs text-ink-muted"
          >
            {high}
          </span>
        ) : (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 -translate-y-1/2 text-xs text-ink-muted"
              style={{ top: `${(PAD / VIEW_H) * 100}%` }}
            >
              {high}
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-0 -translate-y-1/2 text-xs text-ink-muted"
              style={{ top: `${((VIEW_H - PAD) / VIEW_H) * 100}%` }}
            >
              {low}
            </span>
          </>
        )}
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-3 border-t border-hairline-soft pt-2 text-xs text-ink-muted">
        <span className="min-w-0 truncate">{`${first} ${unit} · ${shortDate(series[0].date)}`}</span>
        <span className="min-w-0 truncate text-right font-semibold text-ink">
          {`${latest} ${unit} · ${shortDate(series[series.length - 1].date)}`}
        </span>
      </div>
    </Card>
  );
}
