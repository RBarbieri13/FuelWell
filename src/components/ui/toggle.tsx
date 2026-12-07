"use client";

import { forwardRef } from "react";
import { cn } from "@/lib/utils/cn";

interface ToggleProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role"> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

/**
 * On/off switch (kit `.toggle`): 46x28 track, 22px knob, 44px hit area.
 * Name it with `aria-label` or `aria-labelledby`, or wrap it in a label row.
 */
export const Toggle = forwardRef<HTMLButtonElement, ToggleProps>(
  ({ checked, onCheckedChange, disabled, className, onClick, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) onCheckedChange(!checked);
      }}
      className={cn(
        "relative inline-flex h-7 w-[46px] shrink-0 cursor-pointer items-center rounded-full p-[3px] transition-colors duration-200 after:absolute after:inset-x-0 after:-inset-y-2 after:content-[''] disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-primary-700" : "bg-track",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "block size-[22px] rounded-full bg-surface shadow-segment transition-transform duration-200 motion-reduce:transition-none",
          checked && "translate-x-[18px]",
        )}
      />
    </button>
  ),
);

Toggle.displayName = "Toggle";
