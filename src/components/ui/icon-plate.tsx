import { cn } from "@/lib/utils/cn";
import { toneStyles, type Tone } from "@/lib/design/tones";
import { type LucideIcon } from "lucide-react";

const sizeStyles = {
  sm: { box: "size-8 rounded-full", icon: "size-4" },
  md: { box: "size-10 rounded-full", icon: "size-[18px]" },
  lg: { box: "size-12 rounded-full", icon: "size-[22px]" },
};

/**
 * Deprecated by Paper Lagoon (README 7): use a bare 20px Lucide icon in
 * primary-700 instead. Kept, restyled as a round plate, so nothing breaks.
 *
 * The tinted glyph plate that opened most cards and rows. Centralised because
 * it was hand-rolled on nearly every screen with slightly different radii,
 * ring widths, and icon sizes — which is exactly the drift that makes an app
 * feel assembled rather than designed.
 */
export function IconPlate({
  icon: Icon,
  tone = "primary",
  size = "md",
  className,
  label,
}: {
  icon: LucideIcon;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
  /** Only set when the glyph carries meaning no adjacent text already states. */
  label?: string;
}) {
  const dims = sizeStyles[size];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center",
        dims.box,
        toneStyles[tone].chip,
        className
      )}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <Icon className={dims.icon} strokeWidth={2} />
    </span>
  );
}
