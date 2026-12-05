import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Eye,
  Gauge,
  LockKeyhole,
  Route,
  ShieldCheck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { resolveCoachProviderConfig } from "@/lib/coach/provider-client";
import {
  CHECK_BADGE_LABEL,
  checkBadge,
  getLaunchPreflight,
  previewStatusLabel,
  type CheckBadge,
  type PreflightCheck,
} from "@/lib/launch-preflight";
import {
  deriveLiveAreas,
  latestObservation,
  releaseEvidence,
  type LiveArea,
  type LiveAreaState,
} from "@/lib/release-observations";
import { isPreviewHost } from "@/lib/preview-session";
import { cn } from "@/lib/utils/cn";

const badgeConfig: Record<CheckBadge, { icon: LucideIcon; badge: string; card: string }> = {
  verified: {
    icon: CheckCircle2,
    badge: "bg-mint-block text-primary-800",
    card: "",
  },
  configured: {
    icon: AlertTriangle,
    badge: "bg-lemon-50 text-lemon-700",
    card: "border-lemon-200",
  },
  staged: {
    icon: AlertTriangle,
    badge: "bg-lemon-50 text-lemon-700",
    card: "border-lemon-200",
  },
  "needs-setup": {
    icon: XCircle,
    badge: "bg-accent-50 text-accent-700",
    card: "border-accent-200",
  },
};

const liveStateConfig: Record<LiveAreaState, { label: string; icon: LucideIcon; badge: string }> = {
  verified: { label: "Verified live", icon: CheckCircle2, badge: "bg-mint-block text-primary-800" },
  failed: { label: "Failed", icon: XCircle, badge: "bg-accent-50 text-accent-700" },
  unknown: { label: "Unknown", icon: AlertTriangle, badge: "bg-lemon-50 text-lemon-700" },
};

function formatTime(iso: string | null) {
  const time = Date.parse(iso ?? "");
  return Number.isFinite(time) ? `${new Date(time).toISOString().slice(0, 16).replace("T", " ")} UTC` : "Never";
}

function CheckCard({ check, badge }: { check: PreflightCheck; badge: CheckBadge }) {
  const config = badgeConfig[badge];
  const Icon = config.icon;

  return (
    <Card className={config.card}>
      <div className="flex items-start justify-between gap-3">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", config.badge)}>
          <Icon className="h-3.5 w-3.5" />
          {CHECK_BADGE_LABEL[badge]}
        </span>
        <span className="type-eyebrow text-right leading-snug text-ink-muted">
          {check.requiredForProduction ? "Production gate" : check.requiredForPreview ? "Preview gate" : "Review note"}
        </span>
      </div>
      <h2 className="mt-3.5 type-card-title text-ink">{check.label}</h2>
      <p className="mt-1.5 text-sm leading-normal text-ink-muted">{check.detail}</p>
    </Card>
  );
}

function LiveAreaCard({ area }: { area: LiveArea }) {
  const config = liveStateConfig[area.state];
  const Icon = config.icon;

  return (
    <Card>
      <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold", config.badge)}>
        <Icon className="h-3.5 w-3.5" />
        {config.label}
      </span>
      <h3 className="mt-3.5 type-card-title text-ink">{area.label}</h3>
      <p className="mt-1.5 text-sm leading-normal text-ink-muted">{area.summary}</p>
    </Card>
  );
}

export default async function LaunchPreflightPage() {
  // Internal release tooling: only preview contexts (localhost or deployments
  // that opt in with FUELWELL_PREVIEW_MODE) may render it; production users 404.
  const host = (await headers()).get("host");
  if (!isPreviewHost(host)) notFound();

  const preflight = getLaunchPreflight();
  const live = deriveLiveAreas(releaseEvidence(await latestObservation()), Boolean(resolveCoachProviderConfig()));
  const productionFailures = preflight.checks.filter(
    (check) => check.requiredForProduction && check.state !== "pass"
  );

  return (
    <div>
      <header className="fw-page-inner flex flex-col gap-4 pb-2 md:flex-row md:items-end md:justify-between md:pb-0">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-2 type-eyebrow text-primary-700">
            <Gauge className="h-4 w-4" />
            Launch preflight
          </p>
          <h1 className="mt-3 type-display text-ink">
            Review readiness before Max opens the build
          </h1>
          <p className="mt-1.5 max-w-3xl text-sm leading-normal text-ink-muted">
            Checks local configuration and tracked migration files. The release workflow separately verifies the deployed database, Coach provider, and signed-in journeys.
          </p>
        </div>
        <Link
          href="/preview"
          className={cn(buttonBaseStyles, buttonVariantStyles.primary, buttonSizeStyles.md, "shrink-0 gap-2 self-start md:self-end")}
        >
          Open preview
          <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      <main className="fw-page-inner space-y-4 pb-28 md:space-y-6 md:pb-8 md:pt-2">
        <section className="grid gap-3 lg:grid-cols-3">
          <Card>
            <Eye className="h-5 w-5 text-primary-700" />
            <p className="mt-3 type-hero-figure text-ink">
              {previewStatusLabel(preflight.previewReady)}
            </p>
            <p className="mt-2 type-eyebrow text-ink-muted">
              Preview status
            </p>
          </Card>
          <Card>
            <ShieldCheck className="h-5 w-5 text-primary-700" />
            <p className="mt-3 type-hero-figure text-ink">
              {preflight.configurationReady ? "Configured" : "Incomplete"}
            </p>
            <p className="mt-2 type-eyebrow text-ink-muted">
              Production configuration
            </p>
          </Card>
          <Card>
            <Database className="h-5 w-5 text-primary-700" />
            <p className="mt-3 type-hero-figure text-ink">
              v{preflight.version}
            </p>
            <p className="mt-2 type-eyebrow text-ink-muted">
              App build
            </p>
          </Card>
        </section>

        {!preflight.configurationReady && (
          <div className="rounded-card border border-lemon-200 bg-lemon-50 p-4 md:p-[18px]">
            <div className="flex gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-lemon-700" />
              <div>
                <h2 className="font-sans text-[15px] font-bold text-lemon-700">Production configuration needs attention</h2>
                <p className="mt-1 text-sm leading-normal text-ink">
                  {productionFailures.length} production gate{productionFailures.length === 1 ? " still needs" : "s still need"} proof or setup. Preview review can continue if preview gates are green.
                </p>
              </div>
            </div>
          </div>
        )}

        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {preflight.checks.map((check) => (
            <CheckCard key={check.id} check={check} badge={checkBadge(check, live)} />
          ))}
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="type-sheet-title text-ink">Live checks</h2>
            <p className="mt-1 text-sm leading-normal text-ink-muted">
              {!live.readable ? "Live evidence could not be read."
                : live.checkTimeInvalid ? "The stored check time is invalid."
                : `Last checked: ${formatTime(live.checkedAt)}. ${live.checkedAt ? `${live.expired ? "Expired" : "Expires"}: ${formatTime(live.expiresAt)}.` : "No live check on record."}`}{" "}
              Expired or missing checks show as unknown.
            </p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {live.areas.map((area) => (
              <LiveAreaCard key={area.id} area={area} />
            ))}
          </div>
        </section>

        <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <Card>
            <div className="flex items-start gap-3">
              <Route className="mt-1 h-5 w-5 shrink-0 text-primary-700" />
              <div>
                <h2 className="type-card-title text-[21px] text-ink">Routes included in review health</h2>
                <p className="mt-1 text-sm leading-normal text-ink-muted">
                  These are checked from the preview hub and can be opened directly here.
                </p>
              </div>
            </div>
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              {preflight.routeChecks.map((route) => (
                <Link
                  key={route.path}
                  href={route.path}
                  className="flex min-h-11 items-center justify-between gap-3 rounded-inner bg-page px-4 py-3 text-sm font-semibold text-ink transition-colors hover:bg-primary-50 hover:text-primary-700"
                >
                  <span>{route.label}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              ))}
            </div>
          </Card>

          <Card>
            <LockKeyhole className="h-5 w-5 text-primary-700" />
            <h2 className="mt-3.5 type-card-title text-[21px] text-ink">Data isolation proof</h2>
            <p className="mt-1.5 text-sm leading-normal text-ink-muted">
              Repo evidence currently covers Supabase RLS for profiles, meals, Coach conversations, audit rows, and Coach memory. Durable uploaded artifact history remains staged until a user-scoped object store is added.
            </p>
            <Link
              href="/api/launch-preflight"
              className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "mt-5 gap-2")}
            >
              View safe JSON
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Card>
        </section>
      </main>
    </div>
  );
}
