"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import {
  Apple,
  BookOpen,
  Dumbbell,
  MessageSquare,
  Plus,
  ShoppingBasket,
  TrendingUp,
  UtensilsCrossed,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";

// README 8.16 "Ladder", nearest the pill first. Labels reuse what the app
// already calls an action where one exists ("Log meal", "Ask coach" from the
// dashboard quick actions and the rail).
const actions = [
  { label: "Log meal", href: "/app/log", icon: UtensilsCrossed },
  { label: "Log workout", href: "/app/workouts", icon: Dumbbell },
  { label: "Log single item", href: "/app/log?mode=search", icon: Apple },
  { label: "Ask coach", href: "/app/coach", icon: MessageSquare },
  { label: "Add groceries", href: "/app/grocery-list", icon: ShoppingBasket },
  { label: "Recipes", href: "/app/recipes", icon: BookOpen },
  { label: "Check progress", href: "/app/progress", icon: TrendingUp },
];

const PILL_WIDTH = 140;
const PILL_HEIGHT = 52;
const FIRST_ROW_OFFSET = 61;
const ROW_PITCH = 52;
const DISC_SIZE = 46;
// Distance from the pill's centre to the far edge of the last row.
const COLUMN_REACH = FIRST_ROW_OFFSET + (actions.length - 1) * ROW_PITCH + DISC_SIZE / 2;
const EDGE_GAP = 8;
// Scrolling list, used when the column fits neither way: the gap between rows
// and the padding that keeps their shadows inside the scroll box.
const LIST_ROW_GAP = ROW_PITCH - DISC_SIZE;
const LIST_PAD_X = 12;
const LIST_PAD_Y = FIRST_ROW_OFFSET - PILL_HEIGHT / 2 - DISC_SIZE / 2;
const DRAG_THRESHOLD = 6;
const STORAGE_KEY = "fw-quick-log-position";

type Side = "left" | "right";
type Position = { side: Side; lift: number };

const defaultPosition: Position = { side: "right", lift: 0 };

// Stored position, read through useSyncExternalStore so the server render
// and hydration both use the default and the stored value lands after.
let cachedPosition: Position | null = null;
const positionListeners = new Set<() => void>();

function readPosition(): Position {
  if (cachedPosition) return cachedPosition;
  cachedPosition = defaultPosition;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (
      parsed &&
      (parsed.side === "left" || parsed.side === "right") &&
      Number.isFinite(parsed.lift) &&
      parsed.lift >= 0
    ) {
      cachedPosition = { side: parsed.side, lift: parsed.lift };
    }
  } catch {
    // Unreadable storage keeps the rest position.
  }
  return cachedPosition;
}

function writePosition(position: Position) {
  cachedPosition = position;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Position is a convenience; a full or blocked store just forgets it.
  }
  positionListeners.forEach((listener) => listener());
}

function subscribePosition(listener: () => void) {
  positionListeners.add(listener);
  return () => {
    positionListeners.delete(listener);
  };
}

const desktopQuery = "(min-width: 768px)";

function subscribeDesktop(listener: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
}

function isTextField(element: Element | null) {
  if (!element) return false;
  if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true;
  if (element instanceof HTMLInputElement) {
    return !["button", "checkbox", "radio", "range", "submit", "reset", "file", "color", "image"].includes(
      element.type
    );
  }
  return element instanceof HTMLElement && element.isContentEditable;
}

function subscribeFocus(listener: () => void) {
  document.addEventListener("focusin", listener);
  document.addEventListener("focusout", listener);
  return () => {
    document.removeEventListener("focusin", listener);
    document.removeEventListener("focusout", listener);
  };
}

// Any dialog, sheet or open menu (the user menu panel reaches the pill's
// corner on short phones) hides the pill. So does a page's commit step marked
// data-fw-quick-log-hide (the Log portion picker): its rows end in a plus disc
// on the right, and on short phones one of them always sits under the pill.
const modalSelector =
  '[aria-modal="true"], [role="dialog"], [role="alertdialog"], [role="menu"], [data-fw-quick-log-hide]';

function subscribeModal(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["aria-modal", "role", "data-fw-quick-log-hide"],
  });
  return () => observer.disconnect();
}

// README 8.16 rests the pill above the Coach composer. The composer grows
// upward (attachment tray, upload error), so its top is measured; the fixed
// rest line alone left the tray's Remove buttons under the pill.
const composerSelector = '.fw-coach-page form:has([aria-label="Message Coach"])';

function useComposerClearance(active: boolean) {
  const [clearance, setClearance] = useState<number | null>(null);

  useEffect(() => {
    // Without ResizeObserver the pill keeps the fixed README rest line.
    if (!active || typeof ResizeObserver === "undefined") return;
    let composer: Element | null = null;
    const resize = new ResizeObserver(measure);

    function measure() {
      setClearance(
        composer ? Math.round(window.innerHeight - composer.getBoundingClientRect().top) : null
      );
    }

    function track() {
      const next = document.querySelector(composerSelector);
      if (next === composer) return;
      resize.disconnect();
      composer = next;
      if (composer) resize.observe(composer);
      else measure();
    }

    const mutations = new MutationObserver(track);
    mutations.observe(document.body, { subtree: true, childList: true });
    window.addEventListener("resize", measure);
    track();
    return () => {
      mutations.disconnect();
      resize.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active]);

  return active ? clearance : null;
}

function topBoundary(isDesktop: boolean) {
  if (isDesktop) return EDGE_GAP;
  const header = document.querySelector("[data-fw-mobile-header]");
  return (header?.getBoundingClientRect().bottom ?? 0) + EDGE_GAP;
}

function bottomBoundary(isDesktop: boolean) {
  if (isDesktop) return window.innerHeight - EDGE_GAP;
  const nav = document.querySelector('nav[aria-label="Mobile navigation"]');
  return (nav?.getBoundingClientRect().top ?? window.innerHeight) - EDGE_GAP;
}

// The saved lift is in pixels, so a shorter viewport (rotation, split view)
// can put it above the screen. This is the most the current viewport allows,
// measured from the rest line the probe sits on.
function useMaxLift(active: boolean, probe: RefObject<HTMLElement | null>, restKey: string) {
  const [maxLift, setMaxLift] = useState(Number.POSITIVE_INFINITY);

  useEffect(() => {
    if (!active) return;

    function measure() {
      const node = probe.current;
      if (!node) return;
      const rest = window.innerHeight - node.getBoundingClientRect().bottom;
      setMaxLift(
        Math.max(0, Math.floor(window.innerHeight - rest - PILL_HEIGHT - topBoundary(false)))
      );
    }

    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [active, probe, restKey]);

  return maxLift;
}

type Gesture = {
  pointerId: number;
  startX: number;
  startY: number;
  offsetX: number;
  offsetY: number;
  restBottom: number;
  dragging: boolean;
};

export function QuickLogMenu() {
  const pathname = usePathname();
  const router = useRouter();
  const listId = useId();
  const position = useSyncExternalStore(subscribePosition, readPosition, () => defaultPosition);
  const isDesktop = useSyncExternalStore(
    subscribeDesktop,
    () => window.matchMedia(desktopQuery).matches,
    () => false
  );
  const textFieldFocused = useSyncExternalStore(
    subscribeFocus,
    () => isTextField(document.activeElement),
    () => false
  );
  const modalOpen = useSyncExternalStore(
    subscribeModal,
    () => document.querySelector(modalSelector) !== null,
    () => false
  );

  // Open state is keyed to the route it was opened on, so any navigation
  // (an action, the back gesture) closes the menu without an effect.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const [direction, setDirection] = useState<"up" | "down">("up");
  const [openShift, setOpenShift] = useState(0);
  // Height of the scrolling list, or null when the full column fits.
  const [listMax, setListMax] = useState<number | null>(null);
  const [drag, setDrag] = useState<{ left: number; bottom: number } | null>(null);
  const pillRef = useRef<HTMLButtonElement>(null);
  const restProbeRef = useRef<HTMLSpanElement>(null);
  const rowRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const gesture = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);

  const open = openOn === pathname && !modalOpen;
  const side: Side = isDesktop ? "right" : position.side;
  const onCoach = pathname.startsWith("/app/coach");
  const composerClearance = useComposerClearance(onCoach && !isDesktop);
  const hiddenRoute =
    pathname.startsWith("/app/onboarding") || /^\/app\/workouts\/[^/]+\/live/.test(pathname);
  const maxLift = useMaxLift(
    !isDesktop && !hiddenRoute && !modalOpen,
    restProbeRef,
    `${onCoach}:${composerClearance}`
  );
  const lift = isDesktop ? 0 : Math.min(position.lift, maxLift);
  const restingLift = Math.max(0, lift + (open ? openShift : 0));

  useEffect(() => {
    if (!open) return;
    rowRefs.current[0]?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpenOn(null);
        pillRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const items = [pillRef.current, ...rowRefs.current].filter(
        (item): item is HTMLButtonElement => item !== null
      );
      const index = items.indexOf(document.activeElement as HTMLButtonElement);
      event.preventDefault();
      const next = event.shiftKey
        ? index <= 0
          ? items.length - 1
          : index - 1
        : index === -1 || index === items.length - 1
          ? 0
          : index + 1;
      items[next]?.focus();
    }

    // The open layout is measured once, so a rotation or resize closes it.
    function onResize() {
      setOpenOn(null);
    }

    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  if (hiddenRoute || modalOpen) return null;

  function close(returnFocus: boolean) {
    setOpenOn(null);
    if (returnFocus) pillRef.current?.focus();
  }

  function openMenu() {
    const pill = pillRef.current;
    if (!pill) return;
    const rect = pill.getBoundingClientRect();
    const center = rect.top + rect.height / 2;
    const above = center - topBoundary(isDesktop);
    const below = bottomBoundary(isDesktop) - center;
    // Sliding the pill down (never below its rest line) can make room above.
    const shift = Math.min(0, Math.max(-lift, above - COLUMN_REACH));
    const roomAbove = above - shift;
    if (above >= COLUMN_REACH) {
      setDirection("up");
      setOpenShift(0);
      setListMax(null);
    } else if (below >= COLUMN_REACH) {
      setDirection("down");
      setOpenShift(0);
      setListMax(null);
    } else if (roomAbove >= COLUMN_REACH) {
      setDirection("up");
      setOpenShift(shift);
      setListMax(null);
    } else if (below > roomAbove) {
      // Short viewports (small phones on Coach, landscape) fit the column
      // neither way: the rows become a list that scrolls in the larger gap.
      setDirection("down");
      setOpenShift(0);
      setListMax(Math.floor(below - PILL_HEIGHT / 2));
    } else {
      setDirection("up");
      setOpenShift(shift);
      setListMax(Math.floor(roomAbove - PILL_HEIGHT / 2));
    }
    setOpenOn(pathname);
  }

  function handleClick() {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (open) close(true);
    else openMenu();
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    suppressClick.current = false;
    if (isDesktop || event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    // Capture now: a quick flick can leave the pill before the first move.
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      restBottom: window.innerHeight - rect.bottom - restingLift,
      dragging: false,
    };
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (!current.dragging) {
      const distance = Math.hypot(event.clientX - current.startX, event.clientY - current.startY);
      if (distance < DRAG_THRESHOLD) return;
      current.dragging = true;
      if (open) close(false);
    }
    const minTop = topBoundary(false);
    const maxTop = window.innerHeight - current.restBottom - PILL_HEIGHT;
    const left = Math.min(
      Math.max(event.clientX - current.offsetX, 0),
      window.innerWidth - PILL_WIDTH
    );
    const top = Math.min(Math.max(event.clientY - current.offsetY, minTop), Math.max(minTop, maxTop));
    setDrag({ left, bottom: window.innerHeight - top - PILL_HEIGHT });
  }

  function handlePointerEnd(event: ReactPointerEvent<HTMLButtonElement>) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    gesture.current = null;
    if (!current.dragging) return;
    suppressClick.current = true;
    const rect = event.currentTarget.getBoundingClientRect();
    writePosition({
      side: rect.left + rect.width / 2 < window.innerWidth / 2 ? "left" : "right",
      lift: Math.max(0, Math.round(window.innerHeight - rect.bottom - current.restBottom)),
    });
    setDrag(null);
  }

  function go(href: string) {
    setOpenOn(null);
    router.push(href);
  }

  const scrolls = listMax !== null;
  const placement: CSSProperties = drag
    ? { left: drag.left, bottom: drag.bottom }
    : {
        left:
          side === "right"
            ? `calc(100% - ${PILL_WIDTH}px - var(--fw-ql-edge-right))`
            : "var(--fw-ql-edge-left)",
        bottom: `calc(var(--fw-ql-rest) + ${restingLift}px)`,
      };

  return (
    <>
      {open && (
        <div
          aria-hidden="true"
          onClick={() => close(true)}
          className="fw-anim-scrim fixed inset-0 z-55 bg-primary-950/44"
        />
      )}
      <div
        className={cn(
          "fixed z-55 h-13 w-35",
          "[--fw-ql-edge-left:max(env(safe-area-inset-left),1rem)] [--fw-ql-edge-right:max(env(safe-area-inset-right),1rem)] md:[--fw-ql-edge-right:1.5rem]",
          // Rest line: just above the tab bar, or above the Coach composer.
          onCoach
            ? "[--fw-ql-rest:max(calc(max(env(safe-area-inset-bottom),0.5rem)_+_10rem),var(--fw-ql-composer,0px))] md:[--fw-ql-rest:6.5rem]"
            : "[--fw-ql-rest:calc(max(env(safe-area-inset-bottom),0.5rem)_+_4.25rem)]",
          !onCoach && "md:[--fw-ql-rest:1.5rem]",
          !drag && "transition-[left,bottom] duration-300 ease-out-soft",
          textFieldFocused && !open && "max-md:hidden"
        )}
        style={
          composerClearance === null
            ? placement
            : // Never below the README rest line; higher when the composer
              // grows, keeping 10px clear of it.
              ({ ...placement, "--fw-ql-composer": `${composerClearance + 10}px` } as CSSProperties)
        }
      >
        <button
          ref={pillRef}
          type="button"
          aria-haspopup="true"
          aria-expanded={open}
          aria-controls={listId}
          onClick={handleClick}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className={cn(
            "flex size-full select-none items-center justify-between rounded-full bg-surface px-2 shadow-float ring-1 ring-inset ring-hairline-strong",
            !isDesktop && "touch-none cursor-grab",
            side === "left" && "flex-row-reverse"
          )}
        >
          <span className="flex-1 text-center text-sm font-bold text-ink">
            {open ? "Close" : "Quick log"}
          </span>
          <span
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-700 text-white"
          >
            <Plus
              className={cn(
                "size-4.5 transition-transform duration-250 ease-out-soft",
                open && "rotate-45"
              )}
              strokeWidth={2.6}
            />
          </span>
        </button>

        <span
          ref={restProbeRef}
          aria-hidden="true"
          className="pointer-events-none fixed left-0 size-0"
          style={{ bottom: "var(--fw-ql-rest)" }}
        />

        <ul
          id={listId}
          aria-label="Quick log"
          className={cn(
            "absolute",
            scrolls
              ? "flex w-max overflow-y-auto overscroll-contain"
              : "pointer-events-none inset-0",
            scrolls && (direction === "up" ? "flex-col-reverse" : "flex-col"),
            scrolls && (side === "right" ? "items-end" : "items-start"),
            scrolls && !open && "pointer-events-none"
          )}
          style={
            scrolls
              ? {
                  [side]: 3 - LIST_PAD_X,
                  [direction === "up" ? "bottom" : "top"]: PILL_HEIGHT,
                  maxHeight: listMax,
                  gap: LIST_ROW_GAP,
                  padding: `${LIST_PAD_Y}px ${LIST_PAD_X}px`,
                }
              : undefined
          }
        >
          {actions.map((action, index) => {
            const offset = FIRST_ROW_OFFSET + index * ROW_PITCH + PILL_HEIGHT / 2 - DISC_SIZE / 2;
            return (
              <li
                key={action.href}
                data-open={open}
                className={cn(
                  "fw-ladder-row pointer-events-auto w-max",
                  scrolls ? "shrink-0" : "absolute"
                )}
                style={
                  {
                    "--fw-ladder-i": index,
                    "--fw-ladder-dir": direction === "up" ? 1 : -1,
                    ...(scrolls
                      ? null
                      : { [side]: 3, [direction === "up" ? "bottom" : "top"]: offset }),
                    // Closed rows leave the hit test and the accessibility
                    // tree; visibility only transitions on the way out so the
                    // first row is focusable the moment the menu opens.
                    visibility: open ? "visible" : "hidden",
                    transitionProperty: open
                      ? "transform, opacity"
                      : "transform, opacity, visibility",
                  } as CSSProperties
                }
              >
                <button
                  ref={(node) => {
                    rowRefs.current[index] = node;
                  }}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={() => go(action.href)}
                  className={cn(
                    "flex items-center gap-2 rounded-full",
                    side === "left" && "flex-row-reverse"
                  )}
                >
                  <span className="flex h-10 items-center whitespace-nowrap rounded-full bg-surface px-3.5 text-sm font-semibold text-ink shadow-e3">
                    {action.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-11.5 shrink-0 items-center justify-center rounded-full shadow-disc",
                      index === 0 ? "bg-primary-700 text-white" : "bg-surface text-primary-700"
                    )}
                  >
                    <action.icon className="size-5" strokeWidth={2} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
