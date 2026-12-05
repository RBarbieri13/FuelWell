import Link from "next/link";
import { cn } from "@/lib/utils/cn";

export interface MediaCardProps {
  /** The picture: usually `<Plate>` or `<ExercisePhoto>`. Fills the 16:10 plate (row: 92px wide). */
  plate: React.ReactNode;
  title: React.ReactNode;
  /** Opens the item. The title becomes the link and the whole card takes the click. */
  href?: string;
  /** Use instead of `href` when opening is not navigation (e.g. a sheet). */
  onOpen?: () => void;
  /** Two or three `<Tag>`s. */
  tags?: React.ReactNode;
  /** A small node above the title, e.g. an "In plan · Mon" status tag. */
  eyebrow?: React.ReactNode;
  /** One small line under the title, e.g. "25 min · 4 servings". */
  meta?: React.ReactNode;
  /** A tag laid over the plate's top-left corner. */
  plateTag?: React.ReactNode;
  /** The one action, e.g. an add or save icon button. Sits above the card's link. */
  action?: React.ReactNode;
  /** Card layout only: put the action over the picture's top-right corner, leaving the body full width. */
  actionOnPlate?: boolean;
  layout?: "card" | "row";
  /** Draws the selected edge and announces it on the title. */
  selected?: boolean;
  /** Heading level of the title, default h3. */
  as?: "h2" | "h3" | "h4";
  className?: string;
}

/**
 * Picture card for recipes, workouts, exercises and foods (kit `.media`,
 * `.media.row`). One link, one action: the title opens the item and stretches
 * over the card; the action sits on top.
 */
export function MediaCard({
  plate,
  title,
  href,
  onOpen,
  tags,
  eyebrow,
  meta,
  plateTag,
  action,
  actionOnPlate = false,
  layout = "card",
  selected = false,
  as: Heading = "h3",
  className,
}: MediaCardProps) {
  const row = layout === "row";
  const plateAction = actionOnPlate && !row;
  const stretch = "focus-visible:outline-none! after:absolute after:inset-0 after:z-[1] after:rounded-card after:content-[''] focus-visible:after:ring-3 focus-visible:after:ring-inset focus-visible:after:ring-primary-600";
  const titleText = (
    <>
      {title}
      {selected && <span className="sr-only"> (selected)</span>}
    </>
  );
  const opener = href ? (
    <Link href={href} className={stretch}>
      {titleText}
    </Link>
  ) : onOpen ? (
    <button type="button" onClick={onOpen} className={cn(stretch, "text-left")}>
      {titleText}
    </button>
  ) : (
    titleText
  );
  const interactive = Boolean(href || onOpen);

  return (
    <article
      className={cn(
        "relative flex min-w-0 overflow-hidden rounded-card border border-hairline bg-surface shadow-e2",
        row ? "flex-row items-stretch" : "flex-col",
        interactive && "fw-press transition-colors hover:border-primary-200",
        selected && "border-primary-700 ring-1 ring-primary-700 hover:border-primary-700",
        className,
      )}
    >
      <div
        className={cn(
          "relative shrink-0 overflow-hidden bg-mint-block [&>img]:absolute [&>img]:inset-0 [&>img]:size-full [&>img]:object-cover [&>span]:absolute [&>span]:inset-0 [&>svg]:absolute [&>svg]:inset-0 [&>svg]:size-full",
          row ? "w-[92px] self-stretch" : "aspect-[16/10] w-full",
        )}
      >
        {plate}
        {plateTag && <div className="absolute top-2.5 left-2.5 z-[1]">{plateTag}</div>}
        {plateAction && action && <div className="absolute top-2.5 right-2.5 z-[2]">{action}</div>}
      </div>
      <div className={cn("flex min-w-0 flex-1 gap-3", row ? "items-center px-3.5 py-3" : "px-3.5 pt-3 pb-3.5")}>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {eyebrow && <div className="relative z-[2] flex min-w-0">{eyebrow}</div>}
          <Heading className={cn("type-card-title text-ink", row ? "line-clamp-2 text-base" : "line-clamp-2")}>{opener}</Heading>
          {meta && <p className="type-meta truncate text-ink-muted">{meta}</p>}
          {tags && <div className="flex min-w-0 flex-wrap gap-1.5">{tags}</div>}
        </div>
        {action && !plateAction && <div className={cn("relative z-[2] shrink-0", !row && "self-end")}>{action}</div>}
      </div>
    </article>
  );
}
