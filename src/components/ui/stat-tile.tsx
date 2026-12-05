import { cn } from "@/lib/utils/cn";

interface StatTileProps extends React.HTMLAttributes<HTMLDivElement> {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Small sans unit after the figure, e.g. "kcal". */
  unit?: React.ReactNode;
}

/** Labelled figure tile (README 8.13). Lay three out with `grid grid-cols-3 gap-2`. */
export function StatTile({ label, value, unit, className, children, ...props }: StatTileProps) {
  return (
    <div
      className={cn("min-w-0 rounded-inner border border-hairline bg-surface px-3 py-3.5", className)}
      {...props}
    >
      <p className="text-xs font-semibold text-ink-muted">{label}</p>
      <p className="mt-1 type-figure text-ink">
        {value}
        {unit && <span className="font-sans text-xs font-normal text-ink-muted"> {unit}</span>}
      </p>
      {children}
    </div>
  );
}
