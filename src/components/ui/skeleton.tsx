import { cn } from "@/lib/utils/cn";

interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={cn(
        "fw-shimmer rounded-card bg-track",
        className
      )}
      aria-hidden="true"
    />
  );
}
