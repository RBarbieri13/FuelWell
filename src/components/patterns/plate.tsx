import { cn } from "@/lib/utils/cn";
import { foodPlateMarkup, tastePlateMarkup } from "./plates/food-art";
import { FAMILY_LABEL, movementPlateMarkup } from "./plates/movement-art";
import { resolvePlate, type PlateHints, type PlateKind, type PlateSpec } from "./plates/plate-map";

export type { PlateHints, PlateKind, PlateSpec } from "./plates/plate-map";
export { resolvePlate } from "./plates/plate-map";

interface PlateProps {
  kind: PlateKind;
  /** Recipe title, food name, workout title, exercise name or taste label. */
  subject: string;
  hints?: PlateHints;
  /** Use a resolved spec directly, skipping the name lookup. */
  spec?: PlateSpec;
  /**
   * Accessible name. Omit when the plate sits beside a visible title that
   * already names the subject; the plate is then decorative.
   */
  label?: string;
  className?: string;
}

/**
 * Drawn picture plate (BRIEF "Picture plates"): inline SVG, flat shapes and
 * 2px line work on a palette tint, one subject. Fills its box; give the box a
 * size or aspect ratio (MediaCard does 16:10).
 */
export function Plate({ kind, subject, hints, spec, label, className }: PlateProps) {
  const resolved = spec ?? resolvePlate(kind, subject, hints);
  const { markup, aspect } = plateMarkup(resolved);
  return (
    <svg
      viewBox="0 0 160 100"
      preserveAspectRatio={aspect}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      data-plate={resolved.kind === "movement" ? `${resolved.family}` : resolved.subject}
      className={cn("block size-full", className)}
      // Markup comes only from the constant drawings in ./plates, never from the subject text.
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

function plateMarkup(spec: PlateSpec): { markup: string; aspect: string } {
  // Dish drawings carry an oversized background, so "meet" keeps the whole
  // dish visible in a tall row plate while the tint still fills the box.
  if (spec.kind === "food") return { markup: foodPlateMarkup(spec.subject), aspect: spec.subject === "water" ? "xMidYMid slice" : "xMidYMid meet" };
  if (spec.kind === "taste") return { markup: tastePlateMarkup(spec.subject), aspect: "xMidYMid meet" };
  return { markup: movementPlateMarkup(spec.family, spec.setting, spec.seed).markup, aspect: "xMidYMid slice" };
}

/** Short human name of what a plate shows, for captions and default labels. */
export function plateCaption(spec: PlateSpec) {
  if (spec.kind === "movement") return FAMILY_LABEL[spec.family];
  return spec.subject.replace(/-/g, " ");
}
