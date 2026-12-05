"use client";

import { useSessionOwner } from "@/components/auth/preview-identity";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { confirmSessionOwner, IDENTITY_UNAVAILABLE_MESSAGE } from "@/lib/client-identity";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/card";
import { Button, buttonBaseStyles, buttonSizeStyles, buttonVariantStyles } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListCard } from "@/components/ui/list-card";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { StatTile } from "@/components/ui/stat-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import {
  AlertTriangle,
  User,
  LogOut,
  Settings,
  ChevronRight,
  Target,
  Activity,
  Scale,
  Ruler,
  Check,
  Pencil,
  ShieldQuestion,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useUnits } from "@/components/settings/use-units";
import { clearPreferencesForUser } from "@/lib/use-preferences";
import {
  readPreviewOnboardingOverride,
  usePreviewOnboardingOverride,
  writePreviewOnboardingOverride,
} from "@/lib/preview-onboarding";
import {
  clearUserScopedIdentityCaches,
  normalizeDisplayName,
  updateProfileAndVerify,
  type ProfileUpdateClient,
} from "@/lib/profile-preferences";

interface ProfileClientProps {
  email: string;
  displayName: string;
  calorieTarget: number;
  proteinTarget: number;
  carbsTarget: number;
  fatTarget: number;
  goal: string;
  activityLevel: string;
  weightKg: number | null;
  heightCm: number | null;
  onboardingComplete: boolean;
  isPreview?: boolean;
}

export function ProfileClient({
  email,
  displayName,
  calorieTarget,
  proteinTarget,
  carbsTarget,
  fatTarget,
  goal,
  activityLevel,
  weightKg,
  heightCm,
  onboardingComplete,
  isPreview = false,
}: ProfileClientProps) {
  const router = useRouter();
  const expectedOwner = useSessionOwner();
  const { units } = useUnits();
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameValue, setNameValue] = useState(displayName);
  const [currentDisplayName, setCurrentDisplayName] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);

  // In preview mode the completed intake quiz is the source of truth, so the
  // quiz visibly takes effect here (name, goal, activity, targets).
  const previewOverride = usePreviewOnboardingOverride();
  const override = isPreview ? previewOverride : null;
  const effectiveDisplayName = override?.data?.displayName?.trim() || currentDisplayName;
  const effectiveGoal = override?.data?.goal || goal;
  const effectiveActivityLevel = override?.data?.activityLevel || activityLevel;
  const effectiveCalorieTarget = Number(override?.macros?.calories) || calorieTarget;
  const effectiveProteinTarget = Number(override?.macros?.protein) || proteinTarget;
  const effectiveCarbsTarget = Number(override?.macros?.carbs) || carbsTarget;
  const effectiveFatTarget = Number(override?.macros?.fat) || fatTarget;

  const weightLb = weightKg ? Math.round(weightKg * 2.20462) : null;
  const heightIn = heightCm ? Math.round(heightCm / 2.54) : null;

  async function handleSaveName() {
    const normalizedName = normalizeDisplayName(nameValue);
    if (isPreview) {
      const existing = readPreviewOnboardingOverride() ?? {};
      writePreviewOnboardingOverride({
        ...existing,
        data: { ...existing.data, displayName: normalizedName ?? "" },
      });
      setCurrentDisplayName(normalizedName ?? "");
      setNameValue(normalizedName ?? "");
      setNameError(null);
      setEditingName(false);
      return;
    }

    setSavingName(true);
    setNameError(null);
    const supabase = createClient();
    const owner = await confirmSessionOwner(expectedOwner, supabase);
    if (!owner.ok) {
      setNameError(owner.reason === "unavailable" ? IDENTITY_UNAVAILABLE_MESSAGE : "Your session expired. Please sign in again.");
      setSavingName(false);
      return;
    }
    try {
      await updateProfileAndVerify(
        supabase as unknown as ProfileUpdateClient,
        owner.userId,
        { display_name: normalizedName }
      );
      setCurrentDisplayName(normalizedName ?? "");
      setNameValue(normalizedName ?? "");
      setEditingName(false);
      router.refresh();
    } catch (saveError) {
      setNameError(saveError instanceof Error ? saveError.message : "Name save failed.");
    } finally {
      setSavingName(false);
    }
  }

  async function handleSignOut() {
    if (isPreview) {
      router.push("/app/dashboard");
      return;
    }

    const supabase = createClient();
    // The account the server resolved for this page, so the clear cannot be
    // skipped by a lookup that fails.
    if (expectedOwner) {
      clearUserScopedIdentityCaches(expectedOwner);
      clearPreferencesForUser(expectedOwner);
    }
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4 px-4 pt-2 md:gap-6 md:px-9 md:py-8">
      <PageHeader
        title="Profile"
        description="Account, body context, and daily macro targets"
        actions={
          <Link href="/app/settings" className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm)}>
            Settings
            <ChevronRight className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
          </Link>
        }
      />

      {isPreview && (
        <div className="flex gap-2.5 rounded-inner bg-lemon-50 px-3.5 py-3">
          <ShieldQuestion aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-lemon-700" strokeWidth={2} />
          <p className="min-w-0 text-sm font-semibold leading-normal text-lemon-700">
            Preview mode is using a sample user. Edits are local-only for this demo.
          </p>
        </div>
      )}

      <div className="grid min-w-0 gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_352px] lg:items-start lg:gap-10">
        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <Card className="min-w-0">
            <div className="flex min-w-0 items-start gap-3.5">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-full bg-mint-block text-primary-700">
                <User aria-hidden="true" className="size-[22px]" strokeWidth={2} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="type-eyebrow text-primary-700">
                  Account profile
                </p>
                {editingName ? (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1">
                      <Input
                        value={nameValue}
                        onChange={(e) => setNameValue(e.target.value)}
                        placeholder="Your name"
                        autoFocus
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button size="icon" onClick={handleSaveName} loading={savingName} aria-label="Save name">
                        <Check className="size-4" strokeWidth={2.4} />
                      </Button>
                      <Button
                        size="icon"
                        variant="secondary"
                        onClick={() => {
                          setEditingName(false);
                          setNameValue(effectiveDisplayName);
                          setNameError(null);
                        }}
                        aria-label="Cancel name edit"
                      >
                        <X className="size-4" strokeWidth={2.4} />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-1.5 flex min-w-0 items-center gap-2">
                    <h2 className="min-w-0 break-words type-sheet-title text-ink">
                      {effectiveDisplayName || "Set your name"}
                    </h2>
                    <button
                      onClick={() => {
                        setNameValue(effectiveDisplayName);
                        setEditingName(true);
                      }}
                      className="fw-press flex size-11 shrink-0 items-center justify-center rounded-full bg-surface text-primary-800 ring-1 ring-inset ring-hairline-strong hover:bg-primary-50"
                      aria-label="Edit name"
                    >
                      <Pencil className="size-4" strokeWidth={2} />
                    </button>
                  </div>
                )}
                {nameError && (
                  <p role="alert" className="mt-3 rounded-inner border border-accent-200 bg-accent-50 px-3.5 py-2.5 text-sm text-accent-700">
                    {nameError}
                  </p>
                )}
                <p className="mt-1 break-all text-sm text-ink-muted">{email}</p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <HeroStat label="Goal" value={formatGoalShort(effectiveGoal)} />
              <HeroStat label="Activity" value={formatActivityShort(effectiveActivityLevel)} />
              <HeroStat
                label="Setup"
                value={onboardingComplete ? "Complete" : "Needs setup"}
                tone={onboardingComplete ? "default" : "attention"}
              />
            </div>
          </Card>

          <Card className="min-w-0 space-y-4">
            <SectionHeader
              title="Daily targets"
              description="Current plan values used across dashboard, coach, recipes, and logging."
            />

            {onboardingComplete ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <TargetCard
                    label="Calories"
                    value={effectiveCalorieTarget}
                    unit="kcal"
                    tone="calories"
                  />
                  <TargetCard
                    label="Protein"
                    value={effectiveProteinTarget}
                    unit="g"
                    tone="protein"
                  />
                  <TargetCard
                    label="Carbs"
                    value={effectiveCarbsTarget}
                    unit="g"
                    tone="carbs"
                  />
                  <TargetCard
                    label="Fat"
                    value={effectiveFatTarget}
                    unit="g"
                    tone="fat"
                  />
                </div>
                <MacroSplitBar
                  protein={effectiveProteinTarget}
                  carbs={effectiveCarbsTarget}
                  fat={effectiveFatTarget}
                />
              </div>
            ) : (
              <EmptyState
                size="inline"
                icon={Target}
                title="Targets are not finalized yet."
                description="Finish setup to calculate the targets FuelWell uses for every daily decision."
                action={{ label: "Finish setup", href: "/app/onboarding" }}
              />
            )}

            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                href="/app/settings#health-profile"
                className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md, "w-full select-none sm:flex-1")}
              >
                <Pencil className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                Edit targets in Settings
              </Link>
              <Link
                href="/app/onboarding"
                className={cn(buttonBaseStyles, buttonVariantStyles.ghost, buttonSizeStyles.md, "w-full select-none sm:flex-1")}
              >
                <Settings className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
                Retake the setup quiz
              </Link>
            </div>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4 md:gap-6">
          <section aria-labelledby="profile-body-context" className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <h2 id="profile-body-context" className="type-card-title text-[20px] text-ink">Body context</h2>
              <Link
                href="/app/settings#health-profile"
                className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.sm)}
              >
                Edit in Settings
                <ChevronRight className="size-3.5" strokeWidth={2.4} aria-hidden="true" />
              </Link>
            </div>
            {/* Weight and height stay in the list when unrecorded. Dropping the
                rows silently shortened the panel and gave no clue that the two
                values feeding the targets were missing. */}
            <ListCard className="mt-3">
              <InfoRow icon={Target} label="Goal" value={formatGoal(goal)} />
              <InfoRow icon={Activity} label="Activity" value={formatActivity(activityLevel)} />
              <InfoRow
                icon={Scale}
                label="Weight"
                value={
                  weightKg
                    ? units === "metric"
                      ? `${Math.round(weightKg)} kg`
                      : `${weightLb ?? Math.round(weightKg * 2.20462)} lb`
                    : "Not set"
                }
                numeric={!!weightKg}
                unset={!weightKg}
              />
              <InfoRow
                icon={Ruler}
                label="Height"
                value={
                  heightCm
                    ? units === "metric"
                      ? `${Math.round(heightCm)} cm`
                      : `${heightIn ?? Math.round(heightCm / 2.54)} in`
                    : "Not set"
                }
                numeric={!!heightCm}
                unset={!heightCm}
              />
            </ListCard>
          </section>

          <Card className="min-w-0">
            <SectionHeader
              as="h3"
              title="Account actions"
              description="Manage setup and session state."
              action={
                !showSignOutConfirm ? (
                  <Button variant="danger" size="sm" onClick={() => setShowSignOutConfirm(true)}>
                    <LogOut className="size-3.5" strokeWidth={2.4} />
                    Sign out
                  </Button>
                ) : undefined
              }
            />

            {showSignOutConfirm && (
              <div
                role="group"
                aria-live="polite"
                aria-label="Confirm sign out"
                className="animate-in fade-in slide-in-from-top-1 mt-4 flex gap-2.5 rounded-inner border border-accent-200 bg-accent-50 p-3.5 duration-200 ease-out-soft"
              >
                <AlertTriangle className="mt-0.5 size-5 shrink-0 text-accent-700" strokeWidth={2} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-bold leading-normal text-ink">
                    Are you sure you want to sign out?
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button size="sm" className="bg-accent-700 text-white hover:bg-accent-700/90" onClick={handleSignOut}>
                      <LogOut className="size-3.5" strokeWidth={2.4} />
                      Yes, sign out
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setShowSignOutConfirm(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

/**
 * `attention` is not decoration: it is the only place an unfinished setup is
 * visible on this page, so the tile has to read as a state, not a value.
 */
function HeroStat({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "attention";
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-inner px-3 py-3",
        tone === "attention" ? "border border-accent-200 bg-accent-50" : "bg-page"
      )}
    >
      <p className={cn("text-xs font-semibold", tone === "attention" ? "text-accent-700" : "text-ink-muted")}>
        {label}
      </p>
      <p
        className={cn(
          "mt-1 break-words type-figure text-[19px]",
          tone === "attention" ? "text-accent-700" : "text-ink"
        )}
      >
        {value}
      </p>
    </div>
  );
}

const targetTone = {
  calories: toneStyles[toneFor("calories")].text,
  protein: toneStyles[toneFor("protein")].text,
  carbs: toneStyles[toneFor("carbs")].text,
  fat: toneStyles[toneFor("fat")].text,
} as const;

/**
 * Label reads first, figure second. The previous order buried the macro name
 * under the number and produced "kcal calories" as a single run-on caption.
 */
function TargetCard({
  label,
  value,
  unit,
  tone,
}: {
  label: string;
  value: number;
  unit: string;
  tone: keyof typeof targetTone;
}) {
  return (
    <StatTile
      label={<span className={targetTone[tone]}>{label}</span>}
      value={value}
      unit={unit}
    />
  );
}

/**
 * Share-of-calories split for the saved macro targets. Values are derived from
 * the targets themselves (4/4/9 kcal per gram) — there is no separate series.
 */
function MacroSplitBar({
  protein,
  carbs,
  fat,
}: {
  protein: number;
  carbs: number;
  fat: number;
}) {
  const proteinKcal = protein * 4;
  const carbsKcal = carbs * 4;
  const fatKcal = fat * 9;
  const total = proteinKcal + carbsKcal + fatKcal;
  if (total <= 0) return null;
  const pct = (kcal: number) => Math.round((kcal / total) * 100);
  const segments = [
    { label: "Protein", pct: pct(proteinKcal), tone: toneStyles[toneFor("protein")] },
    { label: "Carbs", pct: pct(carbsKcal), tone: toneStyles[toneFor("carbs")] },
    { label: "Fat", pct: pct(fatKcal), tone: toneStyles[toneFor("fat")] },
  ];

  return (
    <div className="rounded-inner bg-page p-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="text-[13px] font-bold text-ink">
          Share of calories
        </p>
        <p className="text-xs text-ink-muted">
          {Math.round(total)} kcal from macros
        </p>
      </div>
      <div
        role="img"
        aria-label={`Calorie split: ${segments[0].pct}% protein, ${segments[1].pct}% carbs, ${segments[2].pct}% fat.`}
        className="relative mt-2 h-2 overflow-hidden rounded-full bg-track"
      >
        <div className="flex h-full gap-0.5">
          {segments.map((segment) => (
            <span
              key={segment.label}
              className="min-w-0.5 rounded-full transition-[width] duration-600 ease-out-soft"
              style={{ width: `${segment.pct}%`, backgroundColor: segment.tone.meter }}
            />
          ))}
        </div>
        {/* Quarter rules give the eye a scale; a stacked bar with no ticks is
            impossible to read comparatively. */}
        <span aria-hidden="true" className="pointer-events-none absolute inset-0">
          {[25, 50, 75].map((tick) => (
            <span
              key={tick}
              className="absolute inset-y-0 w-px bg-surface/60"
              style={{ left: `${tick}%` }}
            />
          ))}
        </span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1">
        {segments.map((segment) => (
          <span key={segment.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("size-2 rounded-full", segment.tone.dot)} />
            <span className="text-xs font-semibold text-ink-muted">
              {segment.label} <span className="text-ink">{segment.pct}%</span>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
  numeric = false,
  unset = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  numeric?: boolean;
  /** Renders the value as a placeholder rather than a recorded figure. */
  unset?: boolean;
}) {
  return (
    <div className="flex min-h-14 min-w-0 items-center justify-between gap-3 px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        <Icon
          aria-hidden="true"
          className={cn("size-5 shrink-0", unset ? "text-ink-muted" : "text-primary-700")}
          strokeWidth={2}
        />
        <span className="truncate text-[15px] font-semibold text-ink">{label}</span>
      </div>
      <span
        className={cn(
          "max-w-[55%] break-words text-right",
          numeric ? "type-figure text-[19px]" : "text-sm font-semibold",
          // "Not set" is a real status the user has to be able to read, so it
          // steps down to ink-muted rather than the ink-faint watermark tone.
          unset ? "text-ink-muted" : "text-ink"
        )}
      >
        {value}
      </span>
    </div>
  );
}

function formatGoal(goal: string): string {
  const map: Record<string, string> = {
    lose: "Lose weight",
    maintain: "Maintain weight",
    gain: "Gain weight",
  };
  return map[goal] || goal;
}

function formatGoalShort(goal: string): string {
  const map: Record<string, string> = {
    lose: "Lose fat",
    maintain: "Maintain",
    gain: "Gain muscle",
  };
  return map[goal] || goal;
}

function formatActivity(level: string): string {
  const map: Record<string, string> = {
    sedentary: "Sedentary",
    light: "Lightly active",
    moderate: "Moderately active",
    active: "Active",
    very_active: "Very active",
  };
  return map[level] || level;
}

function formatActivityShort(level: string): string {
  const map: Record<string, string> = {
    sedentary: "Sedentary",
    light: "Light",
    moderate: "Moderate",
    active: "Active",
    very_active: "Very active",
  };
  return map[level] || level;
}
