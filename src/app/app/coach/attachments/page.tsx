import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { headers } from "next/headers";
import { AttachToCoach } from "@/components/coach/attach-to-coach";
import { getLaunchPreflight } from "@/lib/launch-preflight";
import { isPreviewHost } from "@/lib/preview-session";

export default async function CoachAttachmentsPage() {
  // The preflight page 404s outside preview hosts, so only link to it there.
  const showPreflightLink = isPreviewHost((await headers()).get("host"));
  const checks = getLaunchPreflight().checks;
  const aiCheck = checks.find((check) => check.id === "anthropic");
  const storageCheck = checks.find((check) => check.id === "file-storage");

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-2 pb-8 md:px-9 md:py-8 lg:max-w-5xl">
      <Link
        href="/app/coach"
        className="fw-press -ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-bold text-primary-700 hover:bg-primary-50"
      >
        <ChevronLeft className="size-4" strokeWidth={2.2} aria-hidden="true" />
        Coach
      </Link>
      <h1 className="mt-1 mb-4 type-display text-ink">Attach to Coach</h1>
      <AttachToCoach
        readerReady={aiCheck?.state === "pass"}
        storageReady={storageCheck?.state === "pass"}
        preflightHref={showPreflightLink ? "/app/launch-preflight" : null}
      />
    </div>
  );
}
