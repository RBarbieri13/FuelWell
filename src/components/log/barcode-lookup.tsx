"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { AlertCircle, Barcode, Camera, Flashlight, Keyboard, PackageSearch, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils/cn";
import type { FoodItem } from "@/lib/food-database";
import { cleanServingLabel, portionTotals, shortServingLabel, standardServing, trayItemFromFood, type TrayItem } from "@/lib/log/meal-tray";

type BarcodeResponse =
  | { found: true; barcode: string; provider: string; verified: boolean; food: FoodItem; sourceNote: string }
  | { found: false; barcode: string; message: string };

type Detector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };
type DetectorConstructor = new (options?: { formats?: string[] }) => Detector;

const noopSubscribe = () => () => {};

/** BarcodeDetector plus a camera; false on the server and in browsers without them. */
function useCameraScanSupported() {
  return useSyncExternalStore(
    noopSubscribe,
    () => typeof window !== "undefined" && "BarcodeDetector" in window && Boolean(navigator.mediaDevices?.getUserMedia),
    () => false,
  );
}

/**
 * Scan (LOG-09): a camera frame where the browser can read barcodes, the typed number under it,
 * and a match card that adds a serving in one tap. Lookups use the sample barcode catalog.
 */
export function BarcodeLookup({
  mealWord,
  onAddToTray,
  onLogNow,
}: {
  mealWord: string;
  onAddToTray: (item: TrayItem) => void;
  onLogNow: (item: TrayItem) => void;
}) {
  const hintId = useId();
  const [barcode, setBarcode] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<BarcodeResponse | null>(null);
  const [error, setError] = useState("");
  const tooShort = barcode.trim().length < 8;

  async function lookup(code = barcode) {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch(`/api/food/barcode?barcode=${encodeURIComponent(code)}`);
      const data = (await res.json()) as BarcodeResponse | { error?: string };
      if (!res.ok && "error" in data) setError(data.error ?? "Barcode lookup failed.");
      else setResult(data as BarcodeResponse);
    } catch {
      setError("Barcode lookup is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-3">
      <CameraFrame
        onCode={(code) => {
          setBarcode(code);
          void lookup(code);
        }}
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!tooShort) void lookup();
        }}
        className="flex min-h-[60px] items-center gap-2 rounded-full bg-surface py-1.5 pl-4 pr-1.5 ring-1 ring-inset ring-hairline-strong focus-within:ring-2 focus-within:ring-primary-500"
      >
        <Keyboard className="size-[18px] shrink-0 text-ink-muted" strokeWidth={2} aria-hidden="true" />
        <input
          inputMode="numeric"
          value={barcode}
          onChange={(event) => setBarcode(event.target.value)}
          placeholder="Type the number, e.g. 000000000104"
          aria-label="Barcode number"
          aria-describedby={hintId}
          className="min-w-0 flex-1 bg-transparent text-base tracking-wide text-ink placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none!"
        />
        <Button type="submit" loading={loading} disabled={tooShort} className="h-12 shrink-0">
          Look up
        </Button>
      </form>
      <p id={hintId} className={cn("px-2 text-xs leading-5", tooShort && barcode.trim() ? "font-semibold text-accent-700" : "text-ink-muted")}>
        Sample codes only: lookups use FuelWell&apos;s sample barcode catalog. Barcodes are at least 8 digits.
        {barcode.trim() && ` ${barcode.trim().length} entered.`}
      </p>

      {loading && (
        <div className="space-y-2 rounded-card border border-hairline bg-surface p-4 shadow-e2" role="status" aria-label="Looking up barcode">
          <Skeleton className="h-6 w-52 max-w-full rounded-full" />
          <Skeleton className="h-8 w-40 max-w-full rounded-full" />
          <Skeleton className="h-12 w-full rounded-full" />
        </div>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm leading-5 text-accent-700">
          <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          {error}
        </p>
      )}

      {result?.found === false && (
        <div role="status" className="space-y-3">
          <EmptyState size="inline" icon={PackageSearch} title={`No match for ${result.barcode}`} description={result.message} />
          <Link
            href="/app/log?mode=search"
            className="fw-press inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full bg-surface px-4 text-[14px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
          >
            <Search className="size-4" strokeWidth={2.4} aria-hidden="true" />
            Search foods instead
          </Link>
        </div>
      )}

      {result?.found === true && (
        <MatchCard key={result.food.id} food={result.food} sourceNote={result.sourceNote} mealWord={mealWord} onAddToTray={onAddToTray} onLogNow={onLogNow} />
      )}
    </section>
  );
}

function MatchCard({
  food,
  sourceNote,
  mealWord,
  onAddToTray,
  onLogNow,
}: {
  food: FoodItem;
  sourceNote: string;
  mealWord: string;
  onAddToTray: (item: TrayItem) => void;
  onLogNow: (item: TrayItem) => void;
}) {
  const standard = standardServing(food);
  const [serving, setServing] = useState(standard);
  const totals = portionTotals(food, serving.amount);
  const item = () => trayItemFromFood(food, serving, 1, "barcode_sample");
  return (
    <article className="space-y-3 rounded-card border border-hairline bg-surface p-4 shadow-e2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline-strong">
          <Barcode className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
          Sample code · food database
        </span>
        <span className="text-[13px] text-ink-muted">Standard is {cleanServingLabel(standard.label).replace(/^Standard\s*/, "")}</span>
      </div>
      <h2 className="type-card-title text-[22px] text-ink">{food.name}</h2>
      <div role="radiogroup" aria-label="Serving" className="flex flex-wrap gap-1.5">
        {food.commonServings.map((option) => {
          const on = option.label === serving.label;
          return (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={cleanServingLabel(option.label)}
              onClick={() => setServing(option)}
              className={cn(
                "fw-press inline-flex min-h-11 items-center rounded-full px-4 text-[14px] font-bold transition-colors",
                on ? "bg-primary-700 text-white" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
              )}
            >
              {shortServingLabel(option.label)}
            </button>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-1.5 text-[13px] font-bold">
        <span className="rounded-full bg-sky-50 px-3 py-1 text-sky-700">{totals.protein}g protein</span>
        <span className="rounded-full bg-lemon-50 px-3 py-1 text-lemon-700">{totals.carbs}g carbs</span>
        <span className="rounded-full bg-accent-50 px-3 py-1 text-accent-700">{totals.fat}g fat</span>
      </p>
      <button
        type="button"
        onClick={() => onAddToTray(item())}
        className="fw-press inline-flex min-h-12 w-full items-center justify-center rounded-full bg-primary-700 px-5 text-[15px] font-bold text-white transition-colors hover:bg-primary-800"
      >
        Add to {mealWord} · {totals.calories.toLocaleString()} kcal
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onLogNow(item())}
          className="fw-press inline-flex min-h-11 items-center rounded-full px-3.5 text-sm font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
        >
          Log on its own now
        </button>
        <p className="min-w-0 flex-1 text-right text-xs leading-5 text-ink-muted">{sourceNote}</p>
      </div>
    </article>
  );
}

function CameraFrame({ onCode }: { onCode: (code: string) => void }) {
  const supported = useCameraScanSupported();
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [state, setState] = useState<"idle" | "starting" | "live" | "denied">("idle");
  const [torch, setTorch] = useState<boolean | null>(null);
  const onCodeRef = useRef(onCode);
  useEffect(() => {
    onCodeRef.current = onCode;
  }, [onCode]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), []);

  useEffect(() => {
    if (state !== "live") return;
    const Ctor = (window as unknown as { BarcodeDetector: DetectorConstructor }).BarcodeDetector;
    const detector = new Ctor({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
    let stopped = false;
    const tick = async () => {
      if (stopped || !videoRef.current) return;
      const codes = await detector.detect(videoRef.current).catch(() => []);
      if (codes[0]?.rawValue) {
        streamRef.current?.getTracks().forEach((track) => track.stop());
        setState("idle");
        onCodeRef.current(codes[0].rawValue);
        return;
      }
      window.setTimeout(tick, 300);
    };
    void tick();
    return () => {
      stopped = true;
    };
  }, [state]);

  async function start() {
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      streamRef.current = stream;
      const track = stream.getVideoTracks()[0];
      const caps = (track.getCapabilities?.() ?? {}) as { torch?: boolean };
      setTorch(caps.torch ? false : null);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setState("live");
    } catch {
      setState("denied");
    }
  }

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || torch === null) return;
    await track.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).catch(() => {});
    setTorch(!torch);
  }

  return (
    <div className="relative isolate aspect-[16/10] overflow-hidden rounded-card border border-hairline bg-track md:aspect-[21/9]">
      <video ref={videoRef} muted playsInline aria-hidden="true" className={cn("absolute inset-0 size-full object-cover", state !== "live" && "hidden")} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-[22%] inset-y-[16%]">
        {["left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-xl", "right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-xl", "bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-xl", "bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-xl"].map((corner) => (
          <span key={corner} className={cn("absolute size-7 border-primary-500", corner)} />
        ))}
        <span className="absolute inset-x-[4%] top-1/2 h-0.5 bg-primary-500" />
      </div>
      {state !== "live" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
          {supported ? (
            <Button type="button" variant="secondary" onClick={() => void start()} loading={state === "starting"}>
              <Camera className="size-4" strokeWidth={2.2} aria-hidden="true" />
              {state === "denied" ? "Try the camera again" : "Start camera"}
            </Button>
          ) : (
            <p className="max-w-64 rounded-full bg-surface px-4 py-2 text-[13px] font-semibold text-ink-muted">Camera scanning is not available here. Type the number below.</p>
          )}
          {state === "denied" && <p className="text-xs text-ink-muted">Camera access was not allowed. Type the number below instead.</p>}
        </div>
      )}
      {state === "live" && (
        <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
          {torch !== null ? (
            <button
              type="button"
              onClick={() => void toggleTorch()}
              aria-pressed={torch}
              className="fw-press inline-flex min-h-11 items-center gap-1.5 rounded-full bg-surface px-4 text-sm font-bold text-ink"
            >
              <Flashlight className="size-4" strokeWidth={2} aria-hidden="true" />
              Light
            </button>
          ) : (
            <span />
          )}
          <span className="rounded-full bg-surface px-4 py-2.5 text-sm font-bold text-ink">Hold the code in the frame</span>
        </div>
      )}
    </div>
  );
}
