"use client";

import { Sheet } from "@/components/ui/sheet";
import { Popover } from "./popover";
import { MD_UP, useMediaQuery } from "./use-media-query";

export interface ResponsiveSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where the desktop popover hangs from; focus returns here on close. */
  anchor: React.RefObject<HTMLElement | null>;
  title: React.ReactNode;
  eyebrow?: React.ReactNode;
  description?: React.ReactNode;
  /** Row pinned to the bottom, e.g. `<SheetFootActions>`. */
  foot?: React.ReactNode;
  align?: "start" | "center" | "end";
  closeLabel?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * One set of children, two presentations (BRIEF design direction 3): a
 * bottom sheet under `md`, an anchored popover from `md` up. Only one of the
 * two is mounted at a time, so there is only ever one focus trap.
 */
export function ResponsiveSheet({ anchor, align, ...props }: ResponsiveSheetProps) {
  const desktop = useMediaQuery(MD_UP);
  if (desktop) return <Popover anchor={anchor} align={align} {...props} />;
  return <Sheet {...props} />;
}
