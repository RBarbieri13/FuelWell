import { cn } from "@/lib/utils/cn";
import { forwardRef } from "react";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "tonal" | "ghost" | "danger";
  size?: "sm" | "md" | "lg" | "icon";
  loading?: boolean;
}

export const buttonVariantStyles = {
  primary: "bg-primary-700 text-white hover:bg-primary-800 active:bg-primary-900",
  secondary:
    "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50 active:bg-primary-100",
  tonal:
    "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50 active:bg-primary-100",
  ghost: "text-primary-700 hover:bg-primary-50 active:bg-primary-100",
  danger: "text-accent-700 hover:bg-accent-50 active:bg-accent-100",
};

export const buttonSizeStyles = {
  sm: "min-h-11 px-3.5 py-1.5 text-[13px] gap-1.5 md:min-h-9",
  md: "min-h-11 px-[18px] py-2 text-sm gap-1.5",
  lg: "min-h-11.5 px-[18px] py-2.5 text-[15px] gap-1.5",
  icon: "size-11 p-0 shrink-0",
};

/** Shared base so links styled as buttons (EmptyState, Sheet) match exactly. */
export const buttonBaseStyles =
  "fw-press inline-flex select-none items-center justify-center rounded-full font-bold leading-tight transition-colors disabled:pointer-events-none disabled:opacity-50";

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "primary",
      size = "md",
      loading = false,
      disabled,
      className,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={cn(
          buttonBaseStyles,
          buttonVariantStyles[variant],
          buttonSizeStyles[size],
          className
        )}
        {...props}
      >
        {loading && (
          <svg
            className="-ml-0.5 h-4 w-4 animate-spin"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = "Button";
