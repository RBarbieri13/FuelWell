import { cn } from "@/lib/utils/cn";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "error" | "info" | "neutral" | "recovery" | "alert";
  /** "lg" is the remaining-macro tag (README 8.3). */
  size?: "sm" | "md" | "lg";
  /** Leading status dot. Carries the state when the label is ambiguous. */
  dot?: boolean;
  className?: string;
}

const variantStyles = {
  default: "bg-mint-block text-primary-800",
  success: "bg-mint-block text-primary-800",
  warning: "bg-lemon-50 text-lemon-700",
  error: "bg-accent-50 text-accent-700",
  info: "bg-sky-50 text-sky-700",
  neutral: "bg-page text-ink-muted",
  recovery: "bg-violet-50 text-violet-700",
  alert: "bg-rose-50 text-rose-700",
};

const dotStyles = {
  default: "bg-primary-500",
  success: "bg-primary-500",
  warning: "bg-lemon-500",
  error: "bg-accent-500",
  info: "bg-sky-500",
  neutral: "bg-ink-subtle",
  recovery: "bg-violet-500",
  alert: "bg-rose-500",
};

const sizeStyles = {
  sm: "px-2 py-0.5 text-xs gap-1",
  md: "px-2.5 py-1 text-xs gap-1.5",
  lg: "px-[11px] py-1.5 text-xs gap-1.5",
};

// Tags carry no ring in the product. Legacy marketing pages render the default
// md badge and rely on its ring, so it is kept for that scope only.
const marketingRing =
  "in-[.fw-legacy-marketing]:ring-1 in-[.fw-legacy-marketing]:ring-inset in-[.fw-legacy-marketing]:ring-primary-100";

export function Badge({
  children,
  variant = "default",
  size = "md",
  dot = false,
  className,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-bold",
        variantStyles[variant],
        variant === "default" && marketingRing,
        sizeStyles[size],
        className
      )}
    >
      {dot && (
        <span
          aria-hidden="true"
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotStyles[variant])}
        />
      )}
      {children}
    </span>
  );
}

/** Paper Lagoon calls the read-only pill a tag (README 8.3). Same component. */
export { Badge as Tag };
