import { cn } from "@/lib/utils/cn";
import { forwardRef } from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className, id, ...props }, ref) => {
    const inputId = id || label?.toLowerCase().replace(/\s+/g, "-");

    return (
      <div className="space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-[13px] font-semibold text-ink"
          >
            {label}
          </label>
        )}
        <input
          ref={ref}
          id={inputId}
          className={cn(
            "h-12 w-full rounded-full border bg-surface px-4 py-3 text-base text-ink transition-all duration-150",
            "placeholder:text-ink-subtle",
            "focus:outline-none focus:ring-2 focus:ring-offset-0 focus:border-transparent",
            // The 2px ring is the product focus indicator; without this the
            // global :focus-visible outline draws a second ring around it.
            "[&:not(.fw-legacy-marketing_*)]:focus-visible:outline-none!",
            // Legacy marketing (signup form) keeps its old weight and colours;
            // it overrides height, radius, fill and border colour itself.
            "in-[.fw-legacy-marketing]:font-semibold in-[.fw-legacy-marketing]:text-neutral-800 in-[.fw-legacy-marketing]:placeholder:text-neutral-400",
            error
              ? "border-accent-400 focus:ring-accent-400"
              : "border-hairline-strong focus:ring-primary-500",
            className
          )}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={
            error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined
          }
          {...props}
        />
        {error && (
          <p id={`${inputId}-error`} className="text-[13px] text-accent-700" role="alert">
            {error}
          </p>
        )}
        {hint && !error && (
          <p id={`${inputId}-hint`} className="text-xs text-ink-muted">
            {hint}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
