import { cn } from "@/lib/utils/cn";

interface MintBlockProps extends React.HTMLAttributes<HTMLElement> {
  /** Uppercase label that opens the block. */
  eyebrow?: React.ReactNode;
  /** The one serif sentence (19px; add `statementClassName="text-[22px]"` for the large one). */
  statement?: React.ReactNode;
  statementClassName?: string;
  as?: "div" | "section" | "aside";
}

/**
 * The single next-action / key-signal block a screen may have (README 8.5).
 * Order inside: eyebrow, statement, then children (body copy in
 * `text-sm text-neutral-600`, white inner rows, buttons).
 */
export function MintBlock({
  eyebrow,
  statement,
  statementClassName,
  as: Tag = "div",
  className,
  children,
  ...props
}: MintBlockProps) {
  return (
    <Tag
      className={cn(
        "rounded-card border border-mint-line bg-mint-block p-4 md:p-[18px]",
        className
      )}
      {...props}
    >
      {eyebrow && <p className="type-eyebrow text-primary-700">{eyebrow}</p>}
      {statement && (
        <p className={cn("type-statement text-ink", eyebrow && "mt-2", statementClassName)}>
          {statement}
        </p>
      )}
      {children}
    </Tag>
  );
}
