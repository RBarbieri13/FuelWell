"use client";

import { forwardRef } from "react";
import { Check as CheckIcon, Minus } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export type CheckState = boolean | "mixed";

/** Mixed resolves to checked on the next press, as native checkboxes do. */
export function nextCheckState(state: CheckState): boolean {
  return state !== true;
}

interface CheckProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role"> {
  checked: CheckState;
  onCheckedChange: (checked: boolean) => void;
  /** "sm" draws 20px (RCP-04 option rows); "md" 24px (kit `.check`). Both keep a 44px hit area. */
  size?: "sm" | "md";
}

/**
 * Checkbox (kit `.check`): white with a hairline ring, primary-700 with a
 * white tick when on. Name it with `aria-label`, `aria-labelledby`, or a row label.
 */
export const Check = forwardRef<HTMLButtonElement, CheckProps>(
  ({ checked, onCheckedChange, size = "md", disabled, className, onClick, type = "button", ...props }, ref) => {
    const on = checked !== false;
    return (
      <button
        ref={ref}
        type={type}
        role="checkbox"
        aria-checked={checked}
        disabled={disabled}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) onCheckedChange(nextCheckState(checked));
        }}
        className={cn(
          "relative inline-flex shrink-0 cursor-pointer items-center justify-center text-white transition-colors after:absolute after:left-1/2 after:top-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-[''] disabled:cursor-not-allowed disabled:opacity-50",
          size === "md" ? "size-6 rounded-check" : "size-5 rounded-[6px]",
          on ? "bg-primary-700" : "bg-surface ring-[1.5px] ring-inset ring-hairline-strong hover:ring-primary-500",
          className,
        )}
        {...props}
      >
        {checked === "mixed" ? (
          <Minus aria-hidden="true" className="size-3.5" strokeWidth={3} />
        ) : checked ? (
          <CheckIcon aria-hidden="true" className="size-3.5" strokeWidth={3} />
        ) : null}
      </button>
    );
  },
);

Check.displayName = "Check";
