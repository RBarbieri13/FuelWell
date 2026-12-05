"use client";

import { cn } from "@/lib/utils/cn";
import {
  MUSCLE_LABEL,
  REGIONS,
  silhouetteParts,
  type BodySide,
  type MuscleGroup,
} from "./body-map-data";

export type { BodySide, MuscleGroup } from "./body-map-data";
export {
  CATEGORY_GROUPS,
  FAMILY_GROUPS,
  MUSCLE_GROUPS,
  MUSCLE_LABEL,
  muscleGroupsFromText,
} from "./body-map-data";

type Tone = "primary" | "rose" | "violet";

interface BodyMapProps {
  /** Intensity per group, 0 to 1. Missing groups draw in the resting tint. */
  highlight?: Partial<Record<MuscleGroup, number>>;
  /** Groups drawn at full strength and announced as selected. */
  selected?: readonly MuscleGroup[];
  /** Makes each region a toggle. Omit for a read-only picture. */
  onSelect?: (group: MuscleGroup) => void;
  /** Text beside a region, e.g. "Push 37". Front labels sit left, back labels right. */
  labels?: Partial<Record<MuscleGroup, string>>;
  /** Accessible names for the region buttons, e.g. "Back, Pull, 37 workouts". Defaults to "Back, back". */
  names?: Partial<Record<MuscleGroup, string>>;
  /** Groups that act as buttons when `onSelect` is set; the rest draw as picture only. Defaults to every group. */
  selectable?: readonly MuscleGroup[];
  sides?: "both" | BodySide;
  /** sm 62x122 (WKT-01 card), md 120x236, lg 160x315; labels add side room. */
  size?: "sm" | "md" | "lg";
  /** primary for training load, rose for soreness, violet for recovery. */
  tone?: Tone;
  /** "Front" and "Back" captions under each figure. */
  captions?: boolean;
  /** Accessible name of the whole map. */
  label?: string;
  className?: string;
}

const TONE_STEPS: Record<Tone, [string, string, string]> = {
  primary: ["fill-primary-300", "fill-primary-500", "fill-primary-700"],
  rose: ["fill-rose-100", "fill-rose-500", "fill-rose-700"],
  violet: ["fill-violet-100", "fill-violet-500", "fill-violet-700"],
};

const HEIGHTS = { sm: 122, md: 236, lg: 315 } as const;

function fillFor(value: number | undefined, selected: boolean, tone: Tone) {
  const steps = TONE_STEPS[tone];
  if (selected) return steps[2];
  if (value === undefined || value <= 0) return "fill-primary-100";
  if (value < 0.34) return steps[0];
  if (value < 0.67) return steps[1];
  return steps[2];
}

/**
 * Front and back muscle map (MOV-02, MOV-07, WKT-01). Group ids map to the
 * muscle words the workout data uses through `muscleGroupsFromText` and
 * `CATEGORY_GROUPS`.
 */
export function BodyMap({
  highlight = {},
  selected = [],
  onSelect,
  labels,
  names,
  selectable,
  sides = "both",
  size = "md",
  tone = "primary",
  captions = true,
  label = "Muscle map",
  className,
}: BodyMapProps) {
  const shown: BodySide[] = sides === "both" ? ["front", "back"] : [sides];
  return (
    <div role="group" aria-label={label} className={cn("flex items-start justify-center gap-1.5", className)}>
      {shown.map((side) => (
        <Figure
          key={side}
          side={side}
          highlight={highlight}
          selected={selected}
          onSelect={onSelect}
          labels={labels}
          names={names}
          selectable={selectable}
          height={HEIGHTS[size]}
          tone={tone}
          caption={captions}
        />
      ))}
      {!onSelect && <MapSummary highlight={highlight} selected={selected} />}
    </div>
  );
}

function MapSummary({ highlight, selected }: { highlight: Partial<Record<MuscleGroup, number>>; selected: readonly MuscleGroup[] }) {
  const worked = Array.from(
    new Set([...selected, ...(Object.keys(highlight) as MuscleGroup[]).filter((g) => (highlight[g] ?? 0) > 0)]),
  );
  return <span className="sr-only">{worked.length ? `Worked: ${worked.map((g) => MUSCLE_LABEL[g]).join(", ")}` : "No muscles highlighted"}</span>;
}

function Figure({
  side,
  highlight,
  selected,
  onSelect,
  labels,
  names,
  selectable,
  height,
  tone,
  caption,
}: {
  side: BodySide;
  highlight: Partial<Record<MuscleGroup, number>>;
  selected: readonly MuscleGroup[];
  onSelect?: (group: MuscleGroup) => void;
  labels?: Partial<Record<MuscleGroup, string>>;
  names?: Partial<Record<MuscleGroup, string>>;
  selectable?: readonly MuscleGroup[];
  height: number;
  tone: Tone;
  caption: boolean;
}) {
  const regions = REGIONS[side];
  const sideLabels = regions.filter((region) => labels?.[region.group]);
  const labelRight = side === "back";
  const vbX = sideLabels.length ? (labelRight ? 0 : -64) : 0;
  const vbW = sideLabels.length ? 184 : 120;
  const width = Math.round((height * vbW) / 236);
  const parts = silhouetteParts(side);
  const isButton = (group: MuscleGroup) => Boolean(onSelect) && (!selectable || selectable.includes(group));

  return (
    <figure className="m-0 flex flex-col items-center gap-0.5">
      <svg
        viewBox={`${vbX} 0 ${vbW} 236`}
        width={width}
        height={height}
        className="block max-w-full overflow-visible"
        aria-hidden={onSelect ? undefined : true}
      >
        <g aria-hidden="true" className="fill-mint-line stroke-mint-line" strokeWidth={4} strokeLinejoin="round">
          {parts.map((d, i) => <path key={i} d={d} />)}
        </g>
        <g aria-hidden="true" className="fill-surface">
          {parts.map((d, i) => <path key={i} d={d} />)}
        </g>
        {regions.map((region) => {
          const isSelected = selected.includes(region.group);
          const fill = fillFor(highlight[region.group], isSelected, tone);
          const name = names?.[region.group] ?? `${MUSCLE_LABEL[region.group]}, ${side}`;
          if (!onSelect || !isButton(region.group)) return <path key={region.group} d={region.d} className={cn("transition-[fill] duration-300", fill)} />;
          return (
            <g
              key={region.group}
              role="button"
              tabIndex={0}
              aria-label={name}
              aria-pressed={isSelected}
              onClick={() => onSelect(region.group)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelect(region.group);
                }
              }}
              className="cursor-pointer outline-none [&:focus-visible>path]:stroke-primary-950 [&:focus-visible>path]:[stroke-width:2.5]"
            >
              {/* Wider invisible stroke so small regions still take a finger. */}
              <path d={region.d} className="fill-none stroke-transparent" strokeWidth={10} />
              <path d={region.d} className={cn("transition-[fill] duration-300", fill)} />
            </g>
          );
        })}
        {onSelect && (
          // A neighbour's wide finger stroke sits over a small region drawn
          // before it (chest over shoulders), so each region's own shape is
          // laid on top again to win taps inside it.
          <g aria-hidden="true">
            {regions.filter((region) => isButton(region.group)).map((region) => (
              <path
                key={`hit-${region.group}`}
                d={region.d}
                data-hit={region.group}
                className="cursor-pointer fill-transparent"
                onClick={() => onSelect(region.group)}
              />
            ))}
          </g>
        )}
        {sideLabels.map((region) => {
          const [x, y] = region.anchor;
          const text = labels?.[region.group] ?? "";
          const on = selected.includes(region.group);
          const tx = labelRight ? 124 : -4;
          const edge = labelRight ? 84 : 36;
          const dot = x + (labelRight ? 6 : -6);
          return (
            <g key={`label-${region.group}`} aria-hidden="true">
              <path d={`M${dot} ${y} L${edge} ${y} L${labelRight ? tx - 2 : tx + 2} ${y}`} className="fill-none stroke-ink-faint" strokeWidth={1} />
              <circle cx={dot} cy={y} r={2.2} className="fill-primary-700" />
              <text
                x={tx}
                y={y + 4}
                textAnchor={labelRight ? "start" : "end"}
                className={cn("font-sans text-[12px] font-bold", on ? "fill-primary-700" : "fill-ink")}
              >
                {text}
              </text>
            </g>
          );
        })}
      </svg>
      {caption && <figcaption className="text-xs font-semibold text-ink-muted">{side === "front" ? "Front" : "Back"}</figcaption>}
    </figure>
  );
}
