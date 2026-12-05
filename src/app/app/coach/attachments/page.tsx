import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  CornerDownRight,
  Mail,
  ReceiptText,
  ShieldCheck,
  Table2,
} from "lucide-react";
import { headers } from "next/headers";
import { Badge } from "@/components/ui/badge";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListCard, listRowClassName } from "@/components/ui/list-card";
import { SectionHeader } from "@/components/ui/section-header";
import { getLaunchPreflight } from "@/lib/launch-preflight";
import { isPreviewHost } from "@/lib/preview-session";
import { cn } from "@/lib/utils/cn";

const attachmentTypes = [
  {
    title: "Food photo",
    detail: "Burger, bowl, label, snack, or pantry item.",
    icon: Camera,
    output: "Estimated calories, macro range, and what to confirm.",
  },
  {
    title: "Menu screenshot",
    detail: "Restaurant PDF, photo, webpage capture, or pasted list.",
    icon: ReceiptText,
    output: "Ranked choices based on today’s room and preferences.",
  },
  {
    title: "Email or document",
    detail: "Meal plan, grocery receipt, training plan, PDF, or note.",
    icon: Mail,
    output: "Structured summary with suggested app actions.",
  },
  {
    title: "Table or CSV",
    detail: "Macro exports, ingredient lists, or workout logs.",
    icon: Table2,
    output: "Cleaned rows, totals, and next-step recommendations.",
  },
];

const reviewSteps = [
  "Attach up to five files in Coach.",
  "FuelWell reads image, PDF, email, text, CSV, JSON, Markdown, or HTML content.",
  "The coach explains uncertainty before logging or recommending anything.",
  "You choose whether to log, edit, save, or ignore the result.",
];

export default async function CoachAttachmentsReviewPage() {
  // The preflight page 404s outside preview hosts, so only link to it there.
  const showPreflightLink = isPreviewHost((await headers()).get("host"));
  const preflight = getLaunchPreflight();
  const aiCheck = preflight.checks.find((check) => check.id === "anthropic");
  const storageCheck = preflight.checks.find((check) => check.id === "file-storage");
  const aiPassing = aiCheck?.state === "pass";
  const AiIcon = aiPassing ? CheckCircle2 : AlertTriangle;

  return (
    <div className="px-4 pt-2 md:px-9 md:py-8">
      <header>
        <p className="type-eyebrow text-primary-700">Coach attachment review</p>
        <h1 className="mt-2 type-display text-ink">Upload anything useful</h1>
        <p className="mt-1.5 max-w-3xl text-sm leading-normal text-ink-muted">
          Photos, menus, emails, labels, and training files can become a clearer nutrition or fitness decision.
        </p>
      </header>

      <div className="mt-5 grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_352px] md:gap-10">
        <div className="min-w-0 space-y-4">
          <section className="rounded-card border border-mint-line bg-mint-block p-4 md:p-[18px]">
            <h2 className="type-statement text-ink">
              The coach can interpret the file, but you stay in control.
            </h2>
            <p className="mt-1.5 text-sm leading-normal text-neutral-600">
              File analysis is treated as decision support. FuelWell should describe what it sees, show confidence, ask for missing details, and only log a meal or workout after the user confirms the final numbers.
            </p>
            <p className="mt-4 type-eyebrow text-primary-700">Supported now</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {["Images", "PDFs", "Emails", "CSV / JSON / text"].map((item) => (
                <li
                  key={item}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-surface px-3 py-1.5 text-[13px] font-bold text-ink ring-1 ring-inset ring-hairline-strong"
                >
                  <ShieldCheck aria-hidden="true" className="size-3.5 shrink-0 text-primary-700" strokeWidth={2.4} />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              href="/app/coach"
              className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md, "mt-4")}
            >
              Open Coach
              <ArrowRight aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
            </Link>
          </section>

          <ListCard as="ul">
            {attachmentTypes.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex gap-3 px-4 py-3.5">
                  <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
                  <div className="min-w-0">
                    <h2 className="font-sans text-[15px] font-semibold leading-snug text-ink">{item.title}</h2>
                    <p className="mt-0.5 text-sm leading-normal text-ink-muted">{item.detail}</p>
                    {/* The outcome line is what you get back, so it is marked
                        as a result rather than a second paragraph of equal weight. */}
                    <p className="mt-1.5 flex gap-1.5 text-[13px] font-semibold leading-normal text-primary-800">
                      <CornerDownRight
                        aria-hidden="true"
                        className="mt-0.5 size-3.5 shrink-0 text-primary-700"
                        strokeWidth={2.4}
                      />
                      <span className="min-w-0">{item.output}</span>
                    </p>
                  </div>
                </li>
              );
            })}
          </ListCard>

          <Card>
            <SectionHeader as="h2" title="Review flow" />
            <ol className="mt-3 divide-y divide-hairline-soft">
              {reviewSteps.map((step, index) => (
                <li key={step} className="flex items-start gap-3 py-3 first:pt-1 last:pb-0">
                  <span
                    aria-hidden="true"
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-700 text-[13px] font-bold text-white"
                  >
                    {index + 1}
                  </span>
                  <p className="min-w-0 pt-0.5 text-sm leading-normal text-ink">{step}</p>
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="min-w-0 space-y-4">
          <Card>
            <div className="flex flex-wrap items-center gap-2">
              <AiIcon
                aria-hidden="true"
                className={cn("size-5 shrink-0", aiPassing ? "text-primary-700" : "text-lemon-700")}
                strokeWidth={2}
              />
              <h2 className="font-sans text-[15px] font-bold text-ink">AI interpretation status</h2>
              <Badge dot size="sm" variant={aiPassing ? "success" : "warning"}>
                {aiPassing ? "Ready" : "Check needed"}
              </Badge>
            </div>
            <p className="mt-1.5 text-sm leading-normal text-ink-muted">
              {aiCheck?.detail ??
                "Status check hasn't run yet — open preflight to verify."}
            </p>
            <div className="mt-3 rounded-inner bg-page px-3.5 py-3">
              <div className="flex items-center gap-2">
                <ShieldCheck aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
                <h3 className="font-sans text-sm font-bold text-ink">Artifact storage</h3>
              </div>
              <p className="mt-1 text-sm leading-normal text-ink-muted">
                {storageCheck?.detail ??
                  "Status check hasn't run yet — open preflight to verify."}
              </p>
            </div>
            {showPreflightLink && (
              <Link
                href="/app/launch-preflight"
                className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "mt-3")}
              >
                Open preflight
                <ArrowRight aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={2.4} />
              </Link>
            )}
          </Card>

          <section>
            <SectionHeader
              as="h2"
              title="Try it in chat"
              description="Open Coach, use the paperclip, and send a photo, menu, or file with one of these prompts."
            />
            <ListCard as="ul" className="mt-3">
              {[
                "What is in this meal, and what should I confirm?",
                "Rank this menu for my remaining calories and protein.",
                "Turn this workout plan into a loggable routine.",
              ].map((prompt) => (
                <li key={prompt}>
                  <Link
                    href={`/app/coach?prompt=${encodeURIComponent(prompt)}`}
                    className={cn(listRowClassName(false, true), "fw-press py-3.5")}
                  >
                    <span className="min-w-0 flex-1 text-[15px] font-medium leading-snug text-ink">{prompt}</span>
                    <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-primary-700" strokeWidth={2} />
                  </Link>
                </li>
              ))}
            </ListCard>
          </section>
        </div>
      </div>
    </div>
  );
}
