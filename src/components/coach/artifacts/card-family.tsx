"use client";

import Link from "next/link";
import { ArrowUpRight, Check, Undo2, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";

/**
 * One card family for every Coach artifact (COA-05): a header with icon, eyebrow and serif
 * title, a body, and one action row. Receipts are white (DECISIONS: COA-05/COA-10), confirm
 * cards keep the coral edge because coral means needs-your-OK.
 */
export function CoachCard({
  icon: Icon,
  eyebrow,
  title,
  meta,
  aside,
  tone = "default",
  label,
  children,
  actions,
  className,
  bodyClassName,
}: {
  icon: LucideIcon;
  eyebrow: React.ReactNode;
  title?: React.ReactNode;
  /** One muted line under the title. */
  meta?: React.ReactNode;
  /** Short right-aligned fact in the header row, e.g. "35 min". */
  aside?: React.ReactNode;
  tone?: "default" | "confirm";
  label?: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  const confirm = tone === "confirm";
  return (
    <div
      role="group"
      aria-label={label}
      data-own-edge
      className={cn(
        "relative max-w-full overflow-hidden rounded-card border bg-surface shadow-e2",
        confirm ? "border-accent-200" : "border-hairline",
        className,
      )}
    >
      <div className="flex items-start gap-2.5 px-3.5 pt-3.5">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-8 shrink-0 items-center justify-center rounded-full",
            confirm ? "bg-accent-50 text-accent-700" : "bg-page text-primary-700",
          )}
        >
          <Icon className="size-4" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className={cn("type-eyebrow min-w-0", confirm ? "text-accent-700" : "text-primary-700")}>
              {eyebrow}
            </p>
            {aside && <span className="shrink-0 text-xs font-bold text-ink-muted">{aside}</span>}
          </div>
          {title && (
            <h3 className="type-card-title mt-1 text-[17px] text-ink [overflow-wrap:anywhere]">{title}</h3>
          )}
          {meta && <p className="type-meta mt-1 text-ink-muted">{meta}</p>}
        </div>
      </div>
      {children && <div className={cn("px-3.5 pt-3", !actions && "pb-3.5", bodyClassName)}>{children}</div>}
      {actions ? <CardActions>{actions}</CardActions> : !children ? <div className="pb-3.5" /> : null}
    </div>
  );
}

export function CardActions({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "mt-3 flex flex-wrap items-center gap-2 border-t border-hairline-soft px-3.5 pt-3 pb-3.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** The family header on its own, for cards that keep their own padded body (charts, long lists). */
export function CardHead({
  icon: Icon,
  eyebrow,
  title,
  meta,
  aside,
  className,
}: {
  icon: LucideIcon;
  eyebrow: React.ReactNode;
  title?: React.ReactNode;
  meta?: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-2.5", className)}>
      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-page text-primary-700">
        <Icon className="size-4" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2">
          <p className="type-eyebrow min-w-0 text-primary-700">{eyebrow}</p>
          {aside && <span className="shrink-0 text-xs font-bold text-ink-muted">{aside}</span>}
        </div>
        {title && <h3 className="type-card-title mt-1 text-[17px] text-ink [overflow-wrap:anywhere]">{title}</h3>}
        {meta && <p className="type-meta mt-1 text-ink-muted">{meta}</p>}
      </div>
    </div>
  );
}

/** The page link that sits at the right end of an action row. */
export function CardPageLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      className={cn(
        "fw-press ml-auto inline-flex min-h-11 items-center gap-1 rounded-full px-2.5 text-[13px] font-bold text-primary-700 transition-colors hover:bg-primary-50",
        className,
      )}
    >
      {children}
      <ArrowUpRight className="size-3.5 shrink-0" strokeWidth={2.4} aria-hidden="true" />
    </Link>
  );
}

/** Small secondary pill used inside cards: Undo, + Log, More ideas. */
export function CardPill({
  children,
  className,
  primary = false,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "fw-press relative inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-bold transition-colors after:absolute after:-inset-y-0.5 after:inset-x-0 after:content-[''] disabled:pointer-events-none disabled:opacity-50",
        primary
          ? "bg-primary-700 text-white hover:bg-primary-800"
          : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** The one-line receipt: a saved change with Undo, or the same line after it was reversed. */
export function CoachReceipt({
  title,
  detail,
  done = true,
  struck = false,
  action,
  aside,
  label,
}: {
  title: React.ReactNode;
  detail?: React.ReactNode;
  /** False draws the reversed state: muted disc and an undo glyph. */
  done?: boolean;
  struck?: boolean;
  action?: React.ReactNode;
  aside?: React.ReactNode;
  label?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      data-own-edge
      className={cn(
        "relative flex max-w-full items-center gap-3 rounded-card border border-hairline py-2.5 pr-3 pl-3.5",
        done ? "bg-surface shadow-e2" : "bg-page",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full",
          done ? "bg-primary-700 text-white" : "bg-track text-ink-muted",
        )}
      >
        {done ? <Check className="size-3.5" strokeWidth={3} /> : <Undo2 className="size-3.5" strokeWidth={2.4} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold leading-snug text-ink">{title}</p>
        {detail && (
          <p
            className={cn(
              "type-meta mt-0.5 text-ink-muted [overflow-wrap:anywhere]",
              struck && "line-through decoration-ink-subtle",
            )}
          >
            {detail}
          </p>
        )}
      </div>
      {aside && <span className="shrink-0 text-xs text-ink-muted">{aside}</span>}
      {action}
    </div>
  );
}

export function UndoPill({ onUndo, label }: { onUndo: () => void; label: string }) {
  return (
    <CardPill aria-label={label} onClick={onUndo}>
      <Undo2 className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
      Undo
    </CardPill>
  );
}

const MACRO_TAG = {
  calories: { variant: "default", unit: " kcal" },
  protein: { variant: "info", unit: "g P" },
  carbs: { variant: "warning", unit: "g C" },
  fat: { variant: "error", unit: "g F" },
} as const;

/** Nutrient tags in their own colours: green kcal, sky protein, lemon carbs, coral fat. */
export function MacroTags({
  macros,
  show = ["calories", "protein"],
  className,
}: {
  macros: Partial<Record<keyof typeof MACRO_TAG, number>>;
  show?: Array<keyof typeof MACRO_TAG>;
  className?: string;
}) {
  const keys = show.filter((key) => typeof macros[key] === "number" && Number.isFinite(macros[key]));
  if (keys.length === 0) return null;
  return (
    <span className={cn("flex flex-wrap gap-1.5", className)}>
      {keys.map((key) => (
        <Badge key={key} variant={MACRO_TAG[key].variant} size="md">
          {Math.round(macros[key] as number).toLocaleString()}
          {MACRO_TAG[key].unit}
        </Badge>
      ))}
    </span>
  );
}

export const MACRO_COLOR = {
  calories: "var(--color-primary-500)",
  protein: "var(--color-macro-protein)",
  carbs: "var(--color-macro-carbs)",
  fat: "var(--color-macro-fat)",
} as const;

/** A thin labelled meter: label and "value / target" over a track. */
export function MacroMeter({
  label,
  value,
  target,
  unit = "g",
  color,
}: {
  label: string;
  value: number;
  target: number;
  unit?: string;
  color: string;
}) {
  const pct = target > 0 ? Math.min(100, Math.max(0, (value / target) * 100)) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[13px]">
        <span className="font-semibold text-ink">{label}</span>
        <span className="text-ink-muted">
          <b className="font-bold text-ink">{Math.round(value).toLocaleString()}{unit === "g" ? "g" : ""}</b> /{" "}
          {Math.round(target).toLocaleString()}
          {unit === "g" ? "g" : ` ${unit}`}
        </span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={Math.round(target)}
        aria-valuenow={Math.round(value)}
        className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-track"
      >
        <span className="block h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
    </div>
  );
}
