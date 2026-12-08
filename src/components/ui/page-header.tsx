import { cn } from "@/lib/utils/cn";

interface PageHeaderProps {
  title: React.ReactNode;
  /** The one sentence that says what to do, in primary-700. */
  verdict?: React.ReactNode;
  /** Supporting line under the verdict, muted. */
  description?: React.ReactNode;
  /** Optional trailing control, bottom-aligned (one secondary button). */
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Verdict-first page header (README 8.1): serif H1, verdict line, supporting
 * line. No band, border or icon; it sits on the page background.
 */
export function PageHeader({ title, verdict, description, actions, className }: PageHeaderProps) {
  return (
    <header className={cn("flex items-end justify-between gap-3", className)}>
      <div className="min-w-0">
        <h1 className="type-display text-ink">{title}</h1>
        {verdict && <p className="mt-2 type-verdict text-primary-700">{verdict}</p>}
        {description && (
          <p className={cn("text-sm leading-normal text-ink-muted", verdict ? "mt-1" : "mt-1.5")}>
            {description}
          </p>
        )}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </header>
  );
}
