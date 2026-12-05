"use client";

import { useRef, useState } from "react";
import { AlertCircle, Camera, ImageOff, Info, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ListCard } from "@/components/ui/list-card";
import { Skeleton } from "@/components/ui/skeleton";
import type { PhotoEstimateCandidate, PhotoEstimateResult } from "@/lib/food/photo-estimate";

/** Macro roles carry the same colour as the totals panel and portion picker. */
const CANDIDATE_MACROS: {
  key: "protein" | "carbs" | "fat";
  label: string;
  color: string;
}[] = [
  { key: "protein", label: "protein", color: "var(--color-macro-protein)" },
  { key: "carbs", label: "carbs", color: "var(--color-macro-carbs)" },
  { key: "fat", label: "fat", color: "var(--color-macro-fat)" },
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.readAsDataURL(file);
  });
}

export function PhotoEstimateReview({
  onLogCandidate,
}: {
  onLogCandidate: (candidate: PhotoEstimateCandidate) => void;
}) {
  const requestKey = useRef<string | null>(null);
  const [description, setDescription] = useState("");
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<PhotoEstimateResult | null>(null);

  async function handleFile(file?: File) {
    if (!file) return;
    setError("");
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      setError("Use a JPG, PNG, or WebP meal photo.");
      return;
    }
    requestKey.current = null;
    setImageDataUrl(await readFileAsDataUrl(file));
  }

  async function estimate() {
    const currentDescription =
      (document.querySelector(
        '[aria-label="Describe visible foods"]'
      ) as HTMLTextAreaElement | null)?.value.trim() ||
      descriptionRef.current?.value.trim() ||
      description.trim();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/food/photo-estimate", {
        method: "POST",
        headers: { "Content-Type": "application/json", "idempotency-key": requestKey.current ??= crypto.randomUUID() },
        body: JSON.stringify({
          ...(imageDataUrl ? { imageDataUrl } : {}),
          description: currentDescription || undefined,
        }),
      });
      const data = (await res.json()) as PhotoEstimateResult | { error?: string };
      // Only a photo the model actually analyzed keeps its key; any other answer makes the next tap a new attempt.
      if (!res.ok || !("enabled" in data) || data.enabled !== true) requestKey.current = null;
      if (!res.ok && "error" in data) {
        setError(data.error ?? "Photo estimate failed.");
      } else {
        setResult(data as PhotoEstimateResult);
      }
    } catch {
      setError("Photo estimate is unavailable right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-3">
      {/* Empty-with-action panel (README 8.12) on white rather than mint: the
          mint block on this screen is the "Add to Today's Plate" step. */}
      <div className="flex flex-col items-center gap-2.5 rounded-card border-[1.5px] border-dashed border-primary-200 bg-surface px-5 py-[26px] text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-surface text-primary-700 ring-1 ring-inset ring-hairline">
          <Camera aria-hidden="true" className="size-[22px]" strokeWidth={2} />
        </span>
        <h2 className="type-card-title text-[20px] text-ink">Photo review draft</h2>
        <p className="max-w-sm text-sm leading-normal text-ink-muted">
          Upload a meal photo and review candidates before saving. FuelWell never auto-logs a photo estimate.
        </p>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label="Meal photo"
          onChange={(event) => void handleFile(event.target.files?.[0])}
          className="mt-1.5 block w-full max-w-md cursor-pointer rounded-full bg-page py-1.5 pl-1.5 pr-4 text-left text-sm text-ink-muted file:mr-3 file:min-h-10 file:cursor-pointer file:rounded-full file:border-0 file:bg-primary-700 file:px-4 file:text-[13px] file:font-bold file:text-white hover:file:bg-primary-800"
        />
      </div>

      {imageDataUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={imageDataUrl}
          alt="Selected meal preview"
          className="max-h-56 w-full rounded-card border border-hairline object-cover"
        />
      )}

      <textarea
        ref={descriptionRef}
        value={description}
        onChange={(event) => { requestKey.current = null; setDescription(event.target.value); }}
        placeholder="Optional: describe visible foods, e.g. chicken, rice, broccoli"
        aria-label="Describe visible foods"
        className="min-h-24 w-full min-w-0 rounded-inner bg-surface px-4 py-3 text-base leading-normal text-ink ring-1 ring-inset ring-hairline-strong transition-shadow placeholder:text-ink-subtle focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500"
      />

      <Button
        onClick={estimate}
        loading={loading}
        disabled={!imageDataUrl && description.trim().length < 2}
        className="w-full sm:w-auto"
      >
        <Search className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
        Estimate draft
      </Button>

      {loading && (
        <div
          className="space-y-2"
          role="status"
          aria-label="Building estimate candidates"
        >
          <Skeleton className="h-12 rounded-inner" />
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-[5.5rem] rounded-inner" />
          ))}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm leading-5 text-accent-700"
        >
          <AlertCircle
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={2}
            aria-hidden="true"
          />
          {error}
        </p>
      )}

      {result && (
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-inner bg-lemon-50 px-4 py-3">
            <Info
              className="mt-0.5 size-4 shrink-0 text-lemon-700"
              strokeWidth={2}
              aria-hidden="true"
            />
            <p className="text-sm font-semibold leading-5 text-lemon-700">
              {result.sourceNote} Review is required before anything is saved.
            </p>
          </div>

          {result.candidates.length === 0 ? (
            <EmptyState
              size="inline"
              icon={ImageOff}
              title="No useful draft yet."
              description="Add a short description or use Search so macros stay truthful."
            />
          ) : (
            <ListCard as="ul">
              {result.candidates.map((candidate) => (
                <li
                  key={`${candidate.name}-${candidate.portionLabel}`}
                  className="px-4 py-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="min-w-0 truncate text-[15px] font-semibold leading-snug text-ink">
                          {candidate.name}
                        </p>
                        <Badge variant="warning" size="sm" dot>
                          Assumed portion
                        </Badge>
                      </div>
                      <p className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-ink-muted">
                        <span className="min-w-0 truncate">
                          {candidate.portionLabel}
                        </span>
                        <span className="whitespace-nowrap font-bold text-ink">
                          {candidate.totals.calories.toLocaleString()} kcal
                        </span>
                        {CANDIDATE_MACROS.map((macro) => (
                          <span
                            key={macro.key}
                            className="inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <span
                              aria-hidden="true"
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: macro.color }}
                            />
                            {candidate.totals[macro.key]}
                            g {macro.label}
                          </span>
                        ))}
                      </p>
                      <p className="mt-1.5 text-xs leading-5 text-ink-muted">
                        {candidate.sourceNote}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      className="shrink-0"
                      onClick={() =>
                        onLogCandidate(candidate)
                      }
                    >
                      Save reviewed
                    </Button>
                  </div>
                </li>
              ))}
            </ListCard>
          )}
        </div>
      )}
    </section>
  );
}
