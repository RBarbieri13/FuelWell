import { cn } from "@/lib/utils/cn";
import { toneStyles, type Tone } from "@/lib/design/tones";

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  variant?: "default" | "outlined" | "elevated" | "tinted" | "sunken";
  padding?: "none" | "sm" | "md" | "lg";
  /** Hover edge + press feedback. Only when the whole card is one target. */
  interactive?: boolean;
  /**
   * Tints the whole card to a semantic tone. Use only when the card's subject
   * IS that concept (a soreness panel, a protein breakdown) — never to
   * decorate. Overrides the variant's surface and border.
   */
  tone?: Tone;
}

const paddingMap = {
  none: "",
  sm: "p-4",
  md: "p-4 md:p-[18px]",
  lg: "p-[18px] md:p-[22px]",
};

// Paper Lagoon has one card; the old variant names all map onto it so callers
// keep compiling. "sunken" is the tile: page fill, no edge, inner radius.
const variantMap = {
  default: "rounded-card border border-hairline bg-surface shadow-e2",
  outlined: "rounded-card border border-hairline bg-surface shadow-e2",
  elevated: "rounded-card border border-hairline bg-surface shadow-e2",
  tinted: "rounded-card border border-hairline bg-surface shadow-e2",
  sunken: "rounded-inner bg-page",
};

/** The card surface on its own, for a card that must be a `section`, `ul` or `dl`. Same look as `<Card>`. */
export const cardSurfaceClass = variantMap.default;

export function Card({
  children,
  variant = "default",
  padding = "md",
  interactive = false,
  tone,
  className,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        tone ? cn("rounded-card", toneStyles[tone].surface) : variantMap[variant],
        paddingMap[padding],
        interactive &&
          "fw-press cursor-pointer transition-colors hover:border-primary-200",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
