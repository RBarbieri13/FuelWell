"use client";

import { ProgressMeter } from "@/components/ui/progress-meter";

interface MacroBarProps {
  label: string;
  current: number;
  target: number;
  unit?: string;
  color: string;
  size?: "md" | "lg";
}

export function MacroBar({
  label,
  current,
  target,
  unit = "g",
  color,
  size = "md",
}: MacroBarProps) {
  const large = size === "lg";
  const safeTarget = target > 0 ? target : 1;
  const percent = Math.round((current / safeTarget) * 100);
  const isOver = current > target;
  const left = Math.max(0, Math.round(target - current));
  const unitSuffix = unit === "g" ? "g" : ` ${unit}`;

  return (
    <div className={large ? "space-y-2" : "space-y-1.5"}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className={`min-w-0 font-bold text-ink ${large ? "text-[15px]" : "text-[13px]"}`}>
          {label}
        </span>
        <span className={`whitespace-nowrap text-ink-muted ${large ? "text-sm" : "text-[13px]"}`}>
          <span className={`font-bold ${isOver ? "text-accent-700" : "text-ink"}`}>
            {isOver
              ? `${Math.round(current - target).toLocaleString()}${unitSuffix}`
              : `${left.toLocaleString()}${unitSuffix}`}
          </span>{" "}
          {isOver ? "over" : "left"} · {current.toLocaleString()}/{target.toLocaleString()}
          {unitSuffix} · {percent}%
        </span>
      </div>

      <ProgressMeter
        value={current}
        target={target}
        color={color}
        size={large ? "lg" : "md"}
        label={`${label}: ${current} of ${target} ${unit}`}
      />
    </div>
  );
}
