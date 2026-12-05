import Link from "next/link";
import { cn } from "@/lib/utils/cn";
import { type LucideIcon } from "lucide-react";
import {
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";

interface EmptyStateAction {
  label: string;
  href: string;
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: EmptyStateAction;
  /** Lower-commitment escape hatch shown beside the primary action. */
  secondaryAction?: EmptyStateAction;
  /** "inline" trims the vertical padding for empties nested inside a card. */
  size?: "default" | "inline";
  className?: string;
  /** Extra content under the description, e.g. one-tap fix buttons. Gives the mint fill like an action does. */
  children?: React.ReactNode;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  secondaryAction,
  size = "default",
  className,
  children,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-2.5 rounded-card border-[1.5px] border-dashed border-primary-200 text-center",
        size === "inline" ? "px-4 py-[18px]" : "px-5 py-[26px]",
        (action || children) && "bg-mint-block",
        className
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline">
        <Icon aria-hidden="true" className="size-[22px]" strokeWidth={2} />
      </span>
      <h2 className="type-card-title text-[20px] text-ink">{title}</h2>
      <p className="max-w-sm text-sm leading-normal text-ink-muted">
        {description}
      </p>
      {children}
      {(action || secondaryAction) && (
        <div className="mt-1.5 flex w-full max-w-xs flex-col items-stretch gap-2 sm:w-auto sm:flex-row sm:items-center">
          {action && (
            <Link
              href={action.href}
              className={cn(
                buttonBaseStyles,
                buttonVariantStyles.primary,
                buttonSizeStyles.md,
                "w-full sm:w-auto"
              )}
            >
              {action.label}
            </Link>
          )}
          {secondaryAction && (
            <Link
              href={secondaryAction.href}
              className={cn(
                buttonBaseStyles,
                buttonVariantStyles.secondary,
                buttonSizeStyles.md,
                "w-full sm:w-auto"
              )}
            >
              {secondaryAction.label}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
