import { cn } from "@/lib/utils/cn";
import { type LucideIcon } from "lucide-react";

interface SectionHeaderProps {
  title: string;
  description?: string;
  /** Bare 20px glyph to the left of the title (no plate, README 7). */
  icon?: LucideIcon;
  /** Uppercase kicker above the title, for grouping related sections. */
  eyebrow?: string;
  /** Trailing control — a link, button, or badge. */
  action?: React.ReactNode;
  as?: "h2" | "h3";
  className?: string;
}

/**
 * The title / supporting-copy / trailing-action row that opens nearly every
 * card and section. Centralised so spacing and type scale stay identical
 * across screens instead of drifting per page.
 */
export function SectionHeader({
  title,
  description,
  icon: Icon,
  eyebrow,
  action,
  as: Heading = "h2",
  className,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-x-3 gap-y-2",
        className
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        {Icon && (
          <Icon
            aria-hidden="true"
            className="mt-0.5 size-5 shrink-0 text-primary-700"
            strokeWidth={2}
          />
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="type-eyebrow text-primary-700">
              {eyebrow}
            </p>
          )}
          <Heading
            className={cn(
              "text-ink",
              // h3 sits under 18px, so it stays in the sans (README 6.3).
              Heading === "h2"
                ? "type-card-title text-[20px]"
                : "font-sans text-[15px] font-bold leading-snug",
              eyebrow && "mt-1"
            )}
          >
            {title}
          </Heading>
          {description && (
            <p className="mt-1 text-sm leading-normal text-ink-muted">
              {description}
            </p>
          )}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
