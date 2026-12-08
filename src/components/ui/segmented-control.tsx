"use client";

import { cn } from "@/lib/utils/cn";
import { type LucideIcon } from "lucide-react";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  icon?: LucideIcon;
}

interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Accessible name for the group, e.g. "Log mode". */
  label: string;
  /** "lg" draws 44px segments, for a primary page control on a phone. */
  size?: "md" | "lg";
  className?: string;
}

/**
 * Switches a view (README 8.3): equal pill segments on the track colour, the
 * selected one lifted onto white. Each segment is a toggle button with
 * aria-pressed, so it needs no tabpanel wiring from the caller.
 */
export function SegmentedControl<T extends string>({
  options,
  value,
  onValueChange,
  label,
  size = "md",
  className,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("grid gap-1 rounded-full bg-track p-1", className)}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onValueChange(option.value)}
            className={cn(
              // The drawn pill is 38px; the ::after extends the hit area to 46px.
              "fw-press relative inline-flex min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-bold leading-none transition-colors after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
              size === "lg" ? "h-11 text-sm" : "h-[38px]",
              selected
                ? "bg-surface text-primary-950 shadow-segment"
                : "text-ink-muted hover:text-ink"
            )}
          >
            {Icon && <Icon aria-hidden="true" className="size-[15px] shrink-0" strokeWidth={2} />}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
