import { cn } from "@/lib/utils/cn";

interface RingProps {
  value: number;
  target: number;
  /** Accessible name; the ring has no visible label of its own. */
  label: string;
  /** Fill colour while at or under target. Any CSS colour. */
  color?: string;
  /** Centre content: figure in `type-hero-figure`, caption in `text-[11px] font-semibold text-ink-muted`. */
  children?: React.ReactNode;
  /** Size comes from here: default `size-28` (112px); desktop adds `md:size-33` (132px). */
  className?: string;
}

const RADIUS = 60;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Progress ring (README 8.7): r=60 in a 140 box, 13px round-capped stroke on
 * the track colour, starting at 12 o'clock. Over target the whole ring turns
 * the coral over-target fill.
 */
export function Ring({
  value,
  target,
  label,
  color = "var(--color-primary-500)",
  children,
  className,
}: RingProps) {
  const safeTarget = target > 0 ? target : 1;
  const ratio = Math.max(value, 0) / safeTarget;
  const isOver = ratio > 1;
  const offset = CIRCUMFERENCE * (1 - Math.min(ratio, 1));

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={Math.round(target)}
      className={cn("relative size-28 shrink-0", className)}
    >
      <svg viewBox="0 0 140 140" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="70" cy="70" r={RADIUS} fill="none" strokeWidth="13" className="stroke-track" />
        <circle
          cx="70"
          cy="70"
          r={RADIUS}
          fill="none"
          strokeWidth="13"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-600 ease-out-soft"
          style={{ stroke: isOver ? "var(--color-accent-400)" : color }}
        />
      </svg>
      {children && (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          {children}
        </div>
      )}
    </div>
  );
}
