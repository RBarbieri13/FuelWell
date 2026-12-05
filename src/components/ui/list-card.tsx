import { cn } from "@/lib/utils/cn";
import { forwardRef } from "react";

interface ListCardProps extends React.HTMLAttributes<HTMLElement> {
  /** Use "ul"/"ol" when the rows are ListRow as="li". */
  as?: "div" | "ul" | "ol" | "section";
}

/**
 * White card with zero padding whose rows are split by hairline-soft
 * dividers, none under the last row (README 8.4).
 */
export function ListCard({ as: Tag = "div", className, ...props }: ListCardProps) {
  return (
    <Tag
      className={cn(
        "divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2",
        className
      )}
      {...props}
    />
  );
}

interface RowSlots {
  /** Leading element: checkbox, icon, disc. */
  leading?: React.ReactNode;
  /** Row label, 15px semibold. */
  label?: React.ReactNode;
  /** Meta line under the label, 12px muted. */
  meta?: React.ReactNode;
  /** Right-aligned element; wrap figures in `type-figure text-[19px]`. */
  trailing?: React.ReactNode;
  /** Selected / expanded row gets the mint fill. */
  selected?: boolean;
}

/** Class string for a row, for callers that need a Link or another element. */
export function listRowClassName(selected?: boolean, interactive?: boolean) {
  return cn(
    "flex w-full min-w-0 items-center gap-3 px-4 py-3 text-left",
    interactive && "min-h-11 transition-colors hover:bg-page",
    selected && "bg-mint-block hover:bg-mint-block"
  );
}

function RowContent({ leading, label, meta, trailing, children }: RowSlots & { children?: React.ReactNode }) {
  return (
    <>
      {leading}
      {(label || meta) && (
        <span className="min-w-0 flex-1">
          {label && (
            <span className="block text-[15px] font-semibold leading-snug text-ink">{label}</span>
          )}
          {meta && <span className="mt-0.5 block text-xs text-ink-muted">{meta}</span>}
        </span>
      )}
      {children}
      {trailing && <span className="shrink-0 whitespace-nowrap">{trailing}</span>}
    </>
  );
}

interface ListRowProps extends RowSlots, Omit<React.HTMLAttributes<HTMLElement>, "children"> {
  as?: "div" | "li";
  children?: React.ReactNode;
}

/** A static row inside ListCard. Slots are optional; children render after the label. */
export function ListRow({
  as: Tag = "div",
  leading,
  label,
  meta,
  trailing,
  selected,
  className,
  children,
  ...props
}: ListRowProps) {
  return (
    <Tag className={cn(listRowClassName(selected), className)} {...props}>
      <RowContent leading={leading} label={label} meta={meta} trailing={trailing}>
        {children}
      </RowContent>
    </Tag>
  );
}

interface ListRowButtonProps
  extends RowSlots,
    Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "children"> {
  children?: React.ReactNode;
}

/** A whole-row button inside ListCard (toggle, open, select). */
export const ListRowButton = forwardRef<HTMLButtonElement, ListRowButtonProps>(
  ({ leading, label, meta, trailing, selected, className, children, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(listRowClassName(selected, true), className)}
      {...props}
    >
      <RowContent leading={leading} label={label} meta={meta} trailing={trailing}>
        {children}
      </RowContent>
    </button>
  )
);

ListRowButton.displayName = "ListRowButton";
