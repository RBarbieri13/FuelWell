import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/** Kit `.avatar`: initials on white with a hairline, `lg` on primary-50. */
export function InitialsAvatar({
  initials,
  size = "md",
  className,
}: {
  initials: string;
  size?: "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-sans font-bold text-primary-700",
        size === "md"
          ? "size-8.5 bg-surface text-xs ring-1 ring-inset ring-hairline-strong"
          : "size-13 bg-primary-50 text-[17px]",
        className,
      )}
    >
      {initials}
    </span>
  );
}

/** Kit `.ico`: 32px rounded tile behind a row's icon. */
export function RowIcon({ icon: Icon, tone = "primary" }: { icon: LucideIcon; tone?: "primary" | "danger" | "coach" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-[10px]",
        tone === "danger" ? "bg-accent-50 text-accent-700" : "bg-primary-50 text-primary-700",
        tone === "coach" && "text-accent-500",
      )}
    >
      <Icon className="size-[17px]" strokeWidth={2} />
    </span>
  );
}

export function SoonTag({ children = "Soon" }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex min-h-7 items-center rounded-full bg-surface-muted px-3 text-xs font-bold text-ink-muted">
      {children}
    </span>
  );
}

interface NavRowProps {
  icon: LucideIcon;
  label: React.ReactNode;
  /** Muted line under the label. */
  meta?: React.ReactNode;
  /** Muted value on the right, before the chevron. */
  value?: React.ReactNode;
  /** A tag on the right instead of a value, e.g. `<SoonTag />`. */
  tag?: React.ReactNode;
  href?: string;
  onClick?: () => void;
  selected?: boolean;
  tone?: "primary" | "danger" | "coach";
  /** No chevron, for an action rather than a place. */
  action?: boolean;
  className?: string;
  "aria-current"?: React.AriaAttributes["aria-current"];
}

/**
 * One row of a grouped list (SHL-07, SHL-08, SHL-09, SHL-13): icon tile,
 * label, value or tag, chevron. A link when it has `href`, else a button.
 */
export function NavRow({
  icon,
  label,
  meta,
  value,
  tag,
  href,
  onClick,
  selected,
  tone = "primary",
  action = false,
  className,
  ...aria
}: NavRowProps) {
  const classes = cn(
    "flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-page focus-visible:-outline-offset-3",
    meta ? "min-h-16" : "min-h-14",
    selected && "bg-mint-block hover:bg-mint-block",
    className,
  );
  const content = (
    <>
      <RowIcon icon={icon} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[15px] font-semibold leading-snug", tone === "danger" ? "text-accent-700" : "text-ink")}>
          {label}
        </span>
        {meta && <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">{meta}</span>}
      </span>
      {value !== undefined && value !== null && value !== "" && (
        <span className="max-w-[45%] shrink truncate text-[13px] text-ink-muted">{value}</span>
      )}
      {tag}
      {!action && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-faint" strokeWidth={2} />}
    </>
  );
  if (href) {
    return (
      <Link href={href} onClick={onClick} className={classes} aria-current={aria["aria-current"]}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={classes} aria-current={aria["aria-current"]}>
      {content}
    </button>
  );
}
