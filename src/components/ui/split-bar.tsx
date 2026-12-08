import { cn } from "@/lib/utils/cn";

interface SplitBarProps {
  /** Grams (or any shared unit); widths are proportional. */
  protein: number;
  carbs: number;
  fat: number;
  /** Accessible description, e.g. "Protein 31 g, carbs 40 g, fat 7 g". */
  label: string;
  /** "sm" 6px (timeline cards), "md" 8px (recipe cards). */
  size?: "sm" | "md";
  className?: string;
}

const segments = [
  { key: "protein", color: "var(--color-macro-protein)" },
  { key: "carbs", color: "var(--color-macro-carbs)" },
  { key: "fat", color: "var(--color-macro-fat)" },
] as const;

/** Three-segment macro split bar (README 8.7) in the tones.ts colours. */
export function SplitBar({ protein, carbs, fat, label, size = "sm", className }: SplitBarProps) {
  const values = { protein, carbs, fat };
  const total = protein + carbs + fat;
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "flex w-full gap-0.5 overflow-hidden rounded-full",
        size === "sm" ? "h-1.5" : "h-2",
        total <= 0 && "bg-track",
        className
      )}
    >
      {total > 0 &&
        segments.map((segment) =>
          values[segment.key] > 0 ? (
            <span
              key={segment.key}
              className="h-full"
              style={{ flexGrow: values[segment.key], flexBasis: 0, backgroundColor: segment.color }}
            />
          ) : null
        )}
    </div>
  );
}
