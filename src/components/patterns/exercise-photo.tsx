"use client";

import { useEffect, useRef, useState } from "react";
import { exercisePhotoUrl } from "@/lib/exercise-diagrams";
import { cn } from "@/lib/utils/cn";
import { Plate, type PlateHints } from "./plate";

interface ExercisePhotoProps {
  /** Exercise name as the workout plan spells it, e.g. "Dumbbell press". */
  name: string;
  /** Passed to the drawn plate when no photo is shown. */
  hints?: PlateHints;
  /** Set false to always show the drawn plate (e.g. a dense list). */
  photo?: boolean;
  /** Accessible name; defaults to "<name> form photo" or the plate caption. Pass "" when a visible title names it. */
  label?: string;
  className?: string;
}

/**
 * Real exercise photo where src/lib/exercise-diagrams.ts has a checked match,
 * the drawn exercise plate everywhere else, and the plate again if the photo
 * fails to load (DECISIONS call 1). Fills its box; size the box.
 */
export function ExercisePhoto({ name, hints, photo = true, label, className }: ExercisePhotoProps) {
  const url = photo ? exercisePhotoUrl(name) : undefined;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // An image that fails before hydration never fires onError in React.
  useEffect(() => {
    const img = imgRef.current;
    if (img && url && img.complete && img.naturalWidth === 0) setFailedUrl(url);
  }, [url]);

  const showPhoto = url !== undefined && failedUrl !== url;
  const accessibleName = label ?? `${name} form ${showPhoto ? "photo" : "drawing"}`;

  return (
    <span
      data-exercise-photo={showPhoto ? "photo" : "plate"}
      className={cn("relative block overflow-hidden bg-mint-block", className)}
    >
      {showPhoto ? (
        // Hotlinked like the rest of the app; next/image would need a remote pattern.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imgRef}
          src={url}
          alt={accessibleName}
          loading="lazy"
          decoding="async"
          onError={() => setFailedUrl(url)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <Plate kind="exercise" subject={name} hints={hints} label={accessibleName || undefined} className="absolute inset-0" />
      )}
    </span>
  );
}
