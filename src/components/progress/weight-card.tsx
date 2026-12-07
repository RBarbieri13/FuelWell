import { Tag } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import { formatSigned, lbIn, type WeightSummary, type WeightUnit } from "@/lib/progress-view";
import { formatMonthDay } from "@/lib/calendar-day";

const H = 150;

/**
 * TDY-05 weight card: the latest weight, the change across the range and the
 * distance to goal, over a line with a labelled scale and a dashed goal line.
 * Lines are SVG stretched to the card; labels and dots are HTML so they keep
 * their size at every width. Drawn in the Settings unit.
 */
export function WeightCard({
  summary,
  goalLb,
  sample,
  unit = "lb",
  className,
}: {
  summary: WeightSummary;
  goalLb: number | null;
  sample: boolean;
  unit?: WeightUnit;
  className?: string;
}) {
  const { first } = summary;
  const points = summary.points.map((point) => ({ date: point.date, lb: lbIn(unit, point.lb) }));
  const latest = summary.latest ? { date: summary.latest.date, lb: lbIn(unit, summary.latest.lb) } : null;
  const change = lbIn(unit, summary.change);
  const goal = goalLb === null ? null : Math.round(lbIn(unit, goalLb) * 10) / 10;
  const unitWord = unit === "kg" ? "kilograms" : "pounds";
  const values = points.map((point) => point.lb);
  if (goal !== null) values.push(goal);
  const lo = values.length ? Math.floor(Math.min(...values) - 1) : 0;
  const hi = values.length ? Math.ceil(Math.max(...values) + 1) : 1;
  const span = hi - lo || 1;
  const y = (lb: number) => ((hi - lb) / span) * 100;
  const x = (index: number) => (points.length === 1 ? 50 : (index / (points.length - 1)) * 100);
  const ticks = [hi, (hi + lo) / 2, lo].map((value) => Math.round(value));
  const toGoal = latest && goal !== null ? latest.lb - goal : null;

  return (
    <section
      aria-labelledby="progress-weight-heading"
      className={cn("min-w-0 rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-5", className)}
    >
      <div className="flex items-start justify-between gap-3">
        <h2 id="progress-weight-heading" className="type-card-title text-ink">
          Weight
        </h2>
        {sample && <Tag variant="warning">Sample history</Tag>}
      </div>
      {latest ? (
        <>
          <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="type-hero-figure text-[34px] text-ink">{latest.lb.toFixed(1)}</span>
            <span className="text-[13px] text-ink-muted">{unit}</span>
            {first && points.length > 1 && (
              <span className="text-[13px] text-ink-muted">
                <span className="font-bold text-ink">{formatSigned(change)} {unit}</span> since {formatMonthDay(first.date)}
                {toGoal !== null && toGoal > 0 && ` · ${toGoal.toFixed(1)} ${unit} to goal`}
              </span>
            )}
          </p>
          <div
            role="img"
            aria-label={`Weight across ${points.length} weigh-ins, from ${points[0]?.lb.toFixed(1)} ${unitWord} on ${
              first ? formatMonthDay(first.date) : ""
            } to ${latest.lb.toFixed(1)} ${unitWord} on ${formatMonthDay(latest.date)}${
              goal !== null ? `. Goal ${goal} ${unitWord}` : ""
            }.`}
            className="mt-4 grid grid-cols-[28px_minmax(0,1fr)_56px] gap-x-2"
          >
            <div className="relative" style={{ height: H }} aria-hidden="true">
              {ticks.map((tick) => (
                <span
                  key={tick}
                  className="absolute right-0 -translate-y-1/2 text-[11px] tabular-nums text-ink-muted"
                  style={{ top: `${y(tick)}%` }}
                >
                  {tick}
                </span>
              ))}
            </div>
            <div className="relative" style={{ height: H }} aria-hidden="true">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                {ticks.map((tick) => (
                  <line key={tick} x1="0" x2="100" y1={y(tick)} y2={y(tick)} className="stroke-hairline" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                ))}
                {goal !== null && (
                  <line x1="0" x2="100" y1={y(goal)} y2={y(goal)} className="stroke-primary-300" strokeWidth="2" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
                )}
                {points.length > 1 && (
                  <polyline
                    points={points.map((point, index) => `${x(index)},${y(point.lb)}`).join(" ")}
                    fill="none"
                    className="stroke-primary-950"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </svg>
              {points.map((point, index) => {
                const last = index === points.length - 1;
                return (
                  <span
                    key={point.date}
                    className={cn(
                      "absolute -translate-x-1/2 -translate-y-1/2 rounded-full",
                      last ? "size-3 border-2 border-primary-950 bg-surface" : "size-1.5 bg-primary-950",
                    )}
                    style={{ left: `${x(index)}%`, top: `${y(point.lb)}%` }}
                  />
                );
              })}
            </div>
            <div className="relative" style={{ height: H }} aria-hidden="true">
              <span className="absolute left-0 -translate-y-1/2 text-[12px] font-bold text-ink" style={{ top: `${y(latest.lb)}%` }}>
                {latest.lb.toFixed(1)}
              </span>
              {goal !== null && Math.abs(y(goal) - y(latest.lb)) > 12 && (
                <span className="absolute left-0 -translate-y-1/2 whitespace-nowrap text-[11px] font-bold text-primary-700" style={{ top: `${y(goal)}%` }}>
                  Goal {goal}
                </span>
              )}
            </div>
            <div />
            <div className="mt-2 flex justify-between text-[11px] text-ink-muted" aria-hidden="true">
              {first && <span>{formatMonthDay(first.date)}</span>}
              {points.length > 2 && <span>{formatMonthDay(points[Math.floor((points.length - 1) / 2)].date)}</span>}
              {points.length > 1 && <span>{formatMonthDay(latest.date)}</span>}
            </div>
          </div>
        </>
      ) : (
        <p className="mt-3 text-sm leading-normal text-ink-muted">
          No weigh-ins in this range. Log one and the trend starts here, from your own numbers only.
        </p>
      )}
    </section>
  );
}
