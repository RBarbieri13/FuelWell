"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Camera, Dumbbell, FileText, HardDrive, ImagePlus, Images, Paperclip, ScanText, type LucideIcon } from "lucide-react";
import { COACH_FILE_ACCEPT } from "@/components/coach/coach-composer";
import { handOffFiles } from "@/lib/coach/attachment-handoff";
import { cn } from "@/lib/utils/cn";

const IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
const MAX_FILES = 5;

/**
 * COA-09: a place to add things. Picked files go to the Coach composer in memory, so nothing is
 * uploaded or logged until the member sends the message and then says yes.
 */
export function AttachToCoach({
  readerReady,
  storageReady,
  preflightHref,
}: {
  readerReady: boolean;
  storageReady: boolean;
  preflightHref: string | null;
}) {
  const router = useRouter();

  function pick(files: FileList | null, prompt?: string) {
    if (!files?.length) return;
    handOffFiles(Array.from(files).slice(0, MAX_FILES), prompt);
    router.push("/app/coach");
  }

  return (
    <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6 lg:gap-y-5 lg:space-y-0">
      <section
        aria-labelledby="attach-title"
        className="rounded-card lg:col-start-1 border-[1.5px] border-dashed border-mint-line bg-mint-block px-4 py-6 text-center"
      >
        <span aria-hidden="true" className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface text-primary-700">
          <ImagePlus className="size-6" strokeWidth={2} />
        </span>
        <h2 id="attach-title" className="mt-3 type-card-title text-[22px] text-ink">
          Add a photo or file
        </h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm leading-normal text-neutral-600">
          Up to 5 files, 10 MB each. Nothing is logged until you say yes.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <PickButton icon={Camera} label="Camera" accept={IMAGE_ACCEPT} capture primary onFiles={(f) => pick(f, "Estimate this meal and log it for me.")} />
          <PickButton icon={Images} label="Photos" accept={IMAGE_ACCEPT} multiple onFiles={(f) => pick(f)} />
          <PickButton icon={Paperclip} label="File" accept={COACH_FILE_ACCEPT} multiple onFiles={(f) => pick(f)} />
        </div>
        {!readerReady && (
          <p className="mx-auto mt-3 max-w-sm text-[13px] leading-normal text-lemon-700">
            File reading is not set up on this server yet.
            {preflightHref && (
              <>
                {" "}
                <Link href={preflightHref} className="font-bold underline">
                  Open preflight
                </Link>
              </>
            )}
          </p>
        )}
        <p className="mx-auto mt-3 flex max-w-sm items-start gap-2 text-left text-[13px] leading-normal text-ink-muted" data-testid="attach-storage-status">
          <HardDrive aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-700" strokeWidth={2} />
          <span>
            <b className="font-bold text-ink">File storage: </b>
            {storageReady
              ? "Set up. Files you send while signed in are kept in your private Coach storage."
              : "Not set up on this server yet. Coach reads files for the message you send them with and does not keep them."}
          </span>
        </p>
      </section>

      <section aria-labelledby="attach-back-title" className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <h2 id="attach-back-title" className="type-eyebrow text-primary-700">
          What comes back
        </h2>
        <ul className="mt-2 space-y-3">
          <Example
            icon={Camera}
            title="Food photo"
            prompt="What is in this meal, and what should I confirm?"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[15px] font-bold text-ink">Chicken quinoa bowl</p>
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold text-ink ring-1 ring-inset ring-hairline-strong">Estimate</span>
            </div>
            <p className="mt-1.5 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-[13px] font-bold text-primary-800">480 to 560 kcal</span>
              <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[13px] font-bold text-sky-700">38 to 44g P</span>
            </p>
            <p className="mt-1.5 text-[13px] text-ink-muted">Asks you to confirm before it logs.</p>
          </Example>
          <Example icon={ScanText} title="Menu photo" prompt="Rank this menu for my remaining calories and protein.">
            <ol className="space-y-1.5">
              {[
                ["Grilled chicken bowl", 610],
                ["Salmon salad with rice", 540],
              ].map(([name, kcal], index) => (
                <li key={name} className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                      index === 0 ? "bg-primary-700 text-white" : "bg-surface text-ink-muted",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1 text-[15px] font-semibold text-ink">{name}</span>
                  <span className="text-[13px] text-ink-muted">{kcal} kcal</span>
                </li>
              ))}
            </ol>
          </Example>
          <Example icon={FileText} title="Plan, email or CSV" prompt="Turn this workout plan into a loggable routine.">
            <div className="flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-[15px] font-bold text-ink">
                <Dumbbell aria-hidden="true" className="size-4 text-primary-700" strokeWidth={2} />
                Upper push base
              </p>
              <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs font-bold text-ink ring-1 ring-inset ring-hairline-strong">4 exercises</span>
            </div>
            <p className="mt-1.5 text-[13px] text-ink-muted">Turned into a plan you can start or log.</p>
          </Example>
        </ul>
      </section>

      <div className="flex flex-wrap items-center gap-1.5 lg:col-start-1" role="group" aria-label="Coach reads">
        <span className="mr-1 text-[13px] text-ink-muted">Reads</span>
        {["Images", "PDF", "Email", "CSV, JSON, text"].map((item) => (
          <span key={item} className="inline-flex h-8 items-center rounded-full bg-surface px-3 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline-strong">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}

function Example({ icon: Icon, title, prompt, children }: { icon: LucideIcon; title: string; prompt: string; children: React.ReactNode }) {
  return (
    <li className="rounded-card border border-hairline bg-surface p-3.5 shadow-e2">
      <Link
        href={`/app/coach?prompt=${encodeURIComponent(prompt)}`}
        aria-label={`${title}: ask Coach “${prompt}”`}
        className="fw-press flex min-h-11 items-center gap-3 rounded-full"
      >
        <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full text-primary-700 ring-1 ring-inset ring-hairline-strong">
          <Icon className="size-[18px]" strokeWidth={2} />
        </span>
        <span className="min-w-0 flex-1 text-[17px] font-bold text-ink">{title}</span>
        <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-ink" strokeWidth={2} />
      </Link>
      <div className="mt-3 rounded-inner bg-page px-3.5 py-3">{children}</div>
    </li>
  );
}

function PickButton({
  icon: Icon,
  label,
  accept,
  capture,
  multiple,
  primary,
  onFiles,
}: {
  icon: LucideIcon;
  label: string;
  accept: string;
  capture?: boolean;
  multiple?: boolean;
  primary?: boolean;
  onFiles: (files: FileList | null) => void;
}) {
  return (
    <label
      className={cn(
        "fw-press inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-full px-3.5 text-[15px] font-bold transition-colors",
        "has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-primary-600",
        primary ? "bg-primary-700 text-white hover:bg-primary-800" : "bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50",
      )}
    >
      <Icon className="size-[18px]" strokeWidth={2} aria-hidden="true" />
      {label}
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        {...(capture ? { capture: "environment" as const } : {})}
        className="sr-only"
        aria-label={capture ? "Take a photo for Coach" : label === "Photos" ? "Choose photos for Coach" : "Choose a file for Coach"}
        onChange={(event) => {
          onFiles(event.target.files);
          event.currentTarget.value = "";
        }}
      />
    </label>
  );
}
