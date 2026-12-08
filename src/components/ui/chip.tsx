import { cn } from "@/lib/utils/cn";
import { forwardRef } from "react";

interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * "choice" picks what applies to the current task (meal slot, portion);
   * "filter" narrows a list. They differ only in the selected fill.
   */
  kind?: "choice" | "filter";
  /** Omit for a plain action chip; set to make it a toggle with aria-pressed. */
  selected?: boolean;
}

const kindStyles = {
  choice: {
    base: "h-10 text-primary-800",
    on: "bg-primary-700 text-white ring-primary-700 hover:bg-primary-800",
  },
  filter: {
    base: "h-9 px-3.5 text-ink",
    on: "bg-primary-950 text-white ring-primary-950 hover:bg-primary-900",
  },
};

/** Choice and filter chips (README 8.3). For read-only pills use Tag/Badge. */
export const Chip = forwardRef<HTMLButtonElement, ChipProps>(
  ({ kind = "choice", selected, className, type = "button", ...props }, ref) => {
    const styles = kindStyles[kind];
    return (
      <button
        ref={ref}
        type={type}
        aria-pressed={selected}
        className={cn(
          // Drawn at 36-40px; the ::after takes the hit area to 44px.
          "fw-press relative inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-3 text-[13px] font-bold leading-none ring-1 ring-inset ring-hairline-strong transition-colors after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] hover:bg-primary-50 disabled:pointer-events-none disabled:opacity-50",
          styles.base,
          selected && styles.on,
          className
        )}
        {...props}
      />
    );
  }
);

Chip.displayName = "Chip";
