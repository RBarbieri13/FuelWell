"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Flame, Scale } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { toneFor, toneStyles } from "@/lib/design/tones";
import type { ArtifactSpec } from "@/lib/coach/types";
import type { ArtifactCardProps } from "./contract";
import { CardHead } from "./card-family";

type InflowsOutflowsArtifact = ArtifactSpec & {
  window: string;
  inflowKcal: number;
  outflowKcal: number;
  net: number;
  assumptions?: string[];
};

// README 8.7 ring geometry: r=60 in a 140 viewBox, 13px stroke, drawn at 112px.
const R = 60;
const CIRC = 2 * Math.PI * R;

/** Deterministic grouping — `toLocaleString` can disagree between SSR and client. */
function withThousands(value: number): string {
  const rounded = Math.round(value);
  const sign = rounded < 0 ? "-" : "";
  return sign + String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** 5-digit weekly totals overflow the ring; compact them to e.g. "14.3k". */
function compactKcal(kcal: number): string {
  const rounded = Math.round(kcal);
  return rounded >= 10000 ? `${Math.round(rounded / 100) / 10}k` : withThousands(rounded);
}

function Ring({
  fraction,
  color,
  label,
  kcal,
  scaleKcal,
}: {
  fraction: number;
  color: string;
  label: string;
  kcal: number;
  scaleKcal: number;
}) {
  const clamped = Math.max(0, Math.min(1, fraction));
  const share = Math.round(clamped * 100);

  // Arcs sweep in from zero on mount; the global reduced-motion rule collapses
  // the transition to an instant set.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDrawn(true), 60);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex min-w-0 flex-col items-center gap-2">
      <div className="relative size-28 shrink-0">
        <svg
          viewBox="0 0 140 140"
          className="size-full"
          role="img"
          aria-label={`${label}: ${Math.round(kcal)} kcal, ${share}% of the ${Math.round(scaleKcal)} kcal ring scale`}
        >
          <circle cx="70" cy="70" r={R} fill="none" className="stroke-track" strokeWidth="13" />
          <circle
            cx="70"
            cy="70"
            r={R}
            fill="none"
            stroke={color}
            strokeWidth="13"
            strokeLinecap="round"
            strokeDasharray={`${CIRC * (drawn ? clamped : 0)} ${CIRC}`}
            transform="rotate(-90 70 70)"
            className="transition-[stroke-dasharray] duration-600 ease-out-soft"
          />
        </svg>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1"
        >
          <span className="type-hero-figure text-ink">{compactKcal(kcal)}</span>
          <span className="text-[11px] font-semibold text-ink-muted">kcal</span>
        </span>
      </div>
      <p className="flex items-center gap-1.5 text-[13px] font-bold text-ink">
        <span
          aria-hidden="true"
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
        />
        {label}
      </p>
      <p className="text-xs text-ink-muted">{`${share}% of scale`}</p>
    </div>
  );
}

export function InflowsOutflowsRing({ artifact }: ArtifactCardProps<InflowsOutflowsArtifact>) {
  const inflow = artifact.inflowKcal ?? 0;
  const outflow = artifact.outflowKcal ?? 0;
  const net = artifact.net ?? inflow - outflow;
  const assumptions = artifact.assumptions ?? [];
  const max = Math.max(inflow, outflow, 1);

  const windowLabel = artifact.window === "7d" ? "last 7 days" : "today";
  const hasData = inflow > 0 || outflow > 0;
  const netState = net > 0 ? "surplus" : net < 0 ? "deficit" : "even";
  const netColor =
    net > 0 ? toneStyles[toneFor("overTarget")].meter : toneStyles[toneFor("calories")].meter;
  // The bar can carry the mid-tone fill; the readout needs the darker step to
  // clear 4.5:1 on the tile.
  const netTextClass =
    net > 0 ? "text-rose-700" : net < 0 ? "text-primary-700" : "text-ink";
  // Half-width bar: zero sits at the centre, so surplus and deficit read as
  // opposite directions rather than as the same clamped fill.
  const netWidth = Math.min(Math.abs(net) / max, 1) * 50;

  return (
    <Card padding="sm">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <CardHead icon={Scale} eyebrow="Energy balance" className="min-w-0" />
        <Badge variant="neutral" size="sm" className="shrink-0">
          {windowLabel}
        </Badge>
      </div>

      {!hasData ? (
        <EmptyState
          size="inline"
          icon={Flame}
          title="No energy data yet"
          description="Log a meal or a workout and the in-versus-out split appears here."
        />
      ) : (
        <>
          <div className="mt-3 rounded-inner bg-page p-3">
            <div className="flex flex-wrap items-start justify-center gap-x-6 gap-y-4">
              <Ring
                fraction={inflow / max}
                color={toneStyles[toneFor("calories")].meter}
                label="In"
                kcal={inflow}
                scaleKcal={max}
              />
              {/* Hairline divider keeps the two readouts from reading as one
                  cluster on wide cards; it collapses away when they wrap. */}
              <span
                aria-hidden="true"
                className="hidden w-px self-stretch bg-hairline-strong min-[380px]:block"
              />
              <Ring
                fraction={outflow / max}
                color={toneStyles[toneFor("activity")].meter}
                label="Out"
                kcal={outflow}
                scaleKcal={max}
              />
            </div>

            <p className="mt-3 border-t border-hairline pt-2 text-center text-xs text-ink-muted">
              {`Rings scaled to ${withThousands(max)} kcal`}
            </p>
          </div>

          <div className="mt-2.5 rounded-inner bg-page p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="flex items-baseline gap-1.5">
                <span className="text-xs font-semibold text-ink-muted">Net</span>
                <span className={`type-figure text-[20px] ${netTextClass}`}>
                  {`${net > 0 ? "+" : ""}${withThousands(net)}`}
                </span>
                <span className="text-xs text-ink-muted">kcal</span>
              </p>
              <Badge variant={net > 0 ? "alert" : net < 0 ? "success" : "neutral"} size="sm">
                {netState}
              </Badge>
            </div>

            <div
              className="relative mt-2 h-[9px] w-full overflow-hidden rounded-full bg-track"
              role="img"
              aria-label={`Net ${Math.round(net)} kcal ${netState}, on a scale of plus or minus ${Math.round(max)} kcal`}
            >
              {/* Quarter gridlines so a short bar can be read as a magnitude,
                  not just as "some". */}
              {[25, 75].map((pct) => (
                <span
                  key={pct}
                  aria-hidden="true"
                  className="absolute top-1/2 h-1.5 w-px -translate-y-1/2 bg-ink/10"
                  style={{ left: `${pct}%` }}
                />
              ))}
              <span
                aria-hidden="true"
                className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-ink/30"
              />
              <span
                aria-hidden="true"
                className="absolute inset-y-0 rounded-full transition-[width,left] duration-600 ease-out-soft"
                style={{
                  left: net > 0 ? "50%" : `${50 - netWidth}%`,
                  width: `${netWidth}%`,
                  backgroundColor: netColor,
                }}
              />
            </div>

            <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs text-ink-muted">
              <span className="min-w-0 truncate">{`Deficit -${withThousands(max)}`}</span>
              <span aria-hidden="true">0</span>
              <span className="min-w-0 truncate text-right">{`+${withThousands(max)} surplus`}</span>
            </div>
          </div>
        </>
      )}

      {assumptions.length > 0 && (
        <details className="group mt-3 border-t border-hairline-soft pt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-inner px-1 text-[13px] font-bold text-primary-700 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 truncate">{`Estimate assumptions (${assumptions.length})`}</span>
            <ChevronDown
              aria-hidden="true"
              className="size-4 shrink-0 transition-transform duration-200 ease-out-soft group-open:rotate-180"
            />
          </summary>
          <ul className="mt-1 space-y-1.5 rounded-inner bg-page p-3">
            {assumptions.map((a, i) => (
              <li key={i} className="flex gap-2 text-sm leading-normal text-ink-muted">
                <span
                  aria-hidden="true"
                  className="mt-2 size-1 shrink-0 rounded-full bg-ink-muted"
                />
                <span className="min-w-0">{a}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
