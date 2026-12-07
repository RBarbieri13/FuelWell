"use client";

import { usePreviewIdentity, useSessionOwner } from "@/components/auth/preview-identity";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BarChart3,
  CalendarDays,
  Check,
  ChefHat,
  Clock3,
  Dumbbell,
  Flame,
  HeartPulse,
  Leaf,
  Lock,
  MapPin,
  MessageCircle,
  Ruler,
  Salad,
  Scale,
  ShoppingBasket,
  SlidersHorizontal,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/preview-session";
import {
  assertAuthenticatedResponseOwner,
  createIdentityRequestGate,
  resolveStorageAuthorityMode,
} from "@/lib/authenticated-storage-types";
import {
  confirmSessionOwner,
  IDENTITY_UNAVAILABLE_MESSAGE,
  IDENTITY_UNCONFIRMED_NOTICE,
  subscribeAuthenticatedUserIds,
} from "@/lib/client-identity";
import { documentSaveTarget, type StoredDocumentMode } from "@/lib/use-preferences";
import { draftModeAfterLoad } from "./draft-mode";
import {
  GOAL_AGGRESSIVENESS_OPTIONS,
  calculateAge,
  calculateMacroTargets,
  type ActivityLevel,
  type Gender,
  type Goal,
} from "@/lib/macros";
import { intensityForGoal, intensityOptionsForGoal } from "@/lib/target-save";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { ListCard, ListRowButton, listRowClassName } from "@/components/ui/list-card";
import { Ring } from "@/components/ui/ring";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useUnits, type UnitSystem } from "@/components/settings/use-units";
import { BodyMeasures } from "@/components/onboarding/body-measures";
import { TASTE_PLATE_SUBJECTS } from "@/components/onboarding/taste-plates";
import { Plate } from "@/components/patterns/plate";
import { Logo } from "@/components/ui/logo";
import { UserMenu } from "@/components/layout/user-menu";
import { SessionModeTag } from "@/components/layout/session-mode-tag";
import { SETUP_CHAPTERS, chapterFill, chapterPosition, resumeStepId } from "@/components/onboarding/setup-chapters";
import { StatTile } from "@/components/ui/stat-tile";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import { GOAL_LABELS } from "@/lib/goal-labels";
import {
  readPreviewOnboardingOverride,
  writePreviewOnboardingOverride,
} from "@/lib/preview-onboarding";
import {
  PREVIEW_IDENTITY_SCOPE,
  normalizeAllergies,
  normalizeDisplayName,
  normalizeGoalTimeline,
  onboardingDraftStorageKey,
  toggleAllergySelection,
  updateProfileAndVerify,
  GoalChangeConfirmationRequiredError,
  type GoalChangeConfirmation,
  type ProfileUpdateClient,
} from "@/lib/profile-preferences";
import { writePreviewKindCookie } from "@/lib/preview-kind-cookie";

const LEGACY_STORAGE_KEY = "fuelwell:onboarding:v1";

// The pinned action bar rests on the phone tab bar when the shell draws one
// (58px + its safe-area padding, measured from mobile-nav) and on the screen
// edge when it does not. Sticky offsets are measured inside the shell main's
// bottom padding (--onb-shell-pad, the shell's --fw-main-pad-bottom), so the
// bar subtracts it, and the page pulls it back so
// the bar's resting place and its stuck place are the same.
const PINNED_BAR_VARS =
  "[--onb-bar-bottom:0px] [--onb-bar-safe:env(safe-area-inset-bottom,0px)] [--onb-shell-pad:var(--fw-main-pad-bottom)] md:[--onb-bar-safe:0px]";
const PINNED_BAR_PULL = "-mb-[calc(var(--onb-shell-pad)-var(--onb-bar-bottom))]";
const PINNED_BAR_OFFSET = "bottom-[calc(var(--onb-bar-bottom)-var(--onb-shell-pad))]";
// Keeps a focused field clear of the pinned bar when focus scrolls it into view.
const FIELD_CLEARANCE = "scroll-mb-[calc(var(--onb-bar-bottom)+8.5rem)]";
const PREVIEW_KIND_STORAGE_KEY = "fuelwell:preview-user-kind";

// Each question is its own history entry (decision C), so browser and
// hardware Back step back one question. The trail mirrors this tab's setup
// entries so the in-app back arrow can reuse the browser's entry; it lives in
// sessionStorage because Next rewrites history.state after a reload.
const SETUP_TRAIL_KEY = "fuelwell:onboarding:trail";
type SetupTrail = { ids: string[]; pos: number };

function readTrail(currentId: string): SetupTrail {
  try {
    const trail = JSON.parse(window.sessionStorage.getItem(SETUP_TRAIL_KEY) ?? "null") as SetupTrail | null;
    if (trail && Array.isArray(trail.ids) && trail.ids[trail.pos] === currentId) return trail;
  } catch {
    // A missing or unreadable trail starts a new one.
  }
  return { ids: [currentId], pos: 0 };
}

function writeTrail(trail: SetupTrail) {
  try {
    window.sessionStorage.setItem(SETUP_TRAIL_KEY, JSON.stringify(trail));
  } catch {
    // Without storage the arrow falls back to replacing the entry.
  }
}

function setupUrl(stepId: string) {
  const url = new URL(window.location.href);
  url.searchParams.delete("reset");
  url.searchParams.set("step", stepId);
  return `${url.pathname}${url.search}`;
}

function urlStepId() {
  return new URLSearchParams(window.location.search).get("step");
}

/** Once a reset has run, a reload must not wipe the draft again. */
function dropResetParam() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has("reset")) return;
  url.searchParams.delete("reset");
  window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}`);
}

interface PersistedProgress {
  step: number;
  /** Names the screen; older drafts have only `step` (see resumeStepId). */
  stepId?: string;
  data: OnboardingData;
  /** The Units answer on the body step; absent until the member picks one. */
  units?: UnitSystem;
}

type MacroTargets = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

interface OnboardingData {
  displayName: string;
  dateOfBirth: string;
  gender: Gender | "";
  heightIn: number | "";
  weightLb: number | "";
  activityLevel: ActivityLevel | "";
  goal: Goal | "";
  goalTimeline: string;
  nutritionAggressiveness: string;
  dietFlexibility: string;
  dietaryPreference: string;
  foodsLove: string;
  foodsAvoid: string;
  groceryBudget: string;
  cookingHabits: string;
  allergies: string[];
  dietTastes: string[];
  preferredWorkoutTypes: string[];
  favoriteExerciseMethods: string[];
  workoutLocation: string;
  checkInPreference: string;
  coachStyle: string;
  mealsPerDay: number;
  experienceLevel: string;
}

const INITIAL_DATA: OnboardingData = {
  displayName: "",
  dateOfBirth: "",
  gender: "",
  heightIn: "",
  weightLb: "",
  activityLevel: "",
  goal: "",
  goalTimeline: "steady",
  nutritionAggressiveness: "steady_loss",
  dietFlexibility: "balanced",
  dietaryPreference: "none",
  foodsLove: "",
  foodsAvoid: "",
  groceryBudget: "moderate",
  cookingHabits: "mix",
  allergies: [],
  dietTastes: [],
  preferredWorkoutTypes: [],
  favoriteExerciseMethods: [],
  workoutLocation: "gym_home",
  checkInPreference: "event_driven",
  coachStyle: "direct_supportive",
  mealsPerDay: 3,
  experienceLevel: "beginner",
};

const ALLERGY_OPTIONS = [
  "None",
  "Dairy",
  "Gluten",
  "Nuts",
  "Soy",
  "Eggs",
  "Shellfish",
  "Sesame",
  "Fish",
  "Wheat",
];

const STEP_META = [
  { id: "welcome", title: "Welcome", short: "Start", icon: Sparkles },
  { id: "name", title: "Profile name", short: "Name", icon: UserRound },
  { id: "birthday", title: "Birthday", short: "Age", icon: CalendarDays },
  { id: "biology", title: "Biology", short: "Sex", icon: HeartPulse },
  { id: "body", title: "Body context", short: "Body", icon: Ruler },
  { id: "activity", title: "Activity", short: "Move", icon: Activity },
  { id: "goal", title: "Goal", short: "Goal", icon: Target },
  { id: "pace", title: "Goal pace", short: "Pace", icon: Clock3 },
  { id: "style", title: "Goal aggressiveness", short: "Push", icon: SlidersHorizontal },
  { id: "flexibility", title: "Diet flexibility", short: "Flex", icon: Sparkles },
  { id: "diet", title: "Food style", short: "Diet", icon: Leaf },
  { id: "tastes", title: "Diet tastes", short: "Tastes", icon: Salad },
  { id: "allergies", title: "Allergies", short: "Safety", icon: ShieldCheck },
  { id: "budget", title: "Grocery budget", short: "Budget", icon: ShoppingBasket },
  { id: "workouts", title: "Workouts", short: "Train", icon: Dumbbell },
  { id: "methods", title: "Favorite methods", short: "Methods", icon: Flame },
  { id: "location", title: "Workout location", short: "Where", icon: MapPin },
  { id: "check-ins", title: "Check-ins", short: "Check-ins", icon: Clock3 },
  { id: "coach", title: "Coach style", short: "Coach", icon: MessageCircle },
  { id: "plan", title: "Plan preview", short: "Plan", icon: BadgeCheck },
] satisfies { id: string; title: string; short: string; icon: LucideIcon }[];

type StepId = (typeof STEP_META)[number]["id"];

// The week dots are a picture of a typical week for each level, Monday first.
const ACTIVITY_OPTIONS = [
  { value: "sedentary", label: "Mostly seated", desc: "0 days", week: "0000000", icon: UserRound },
  { value: "light", label: "Light", desc: "1 to 3 days", week: "1001000", icon: Leaf },
  { value: "moderate", label: "Moderate", desc: "3 to 5 days", week: "1011010", icon: Activity },
  { value: "active", label: "Active", desc: "Most days", week: "1110111", icon: Dumbbell },
  { value: "very_active", label: "Very active", desc: "Hard training", week: "1111111", icon: Flame },
] satisfies { value: ActivityLevel; label: string; desc: string; week: string; icon: LucideIcon }[];

const GOAL_OPTIONS = [
  { value: "lose", label: GOAL_LABELS.lose, desc: "A steady calorie deficit", icon: Scale },
  { value: "maintain", label: GOAL_LABELS.maintain, desc: "Hold the current lane", icon: Target },
  { value: "gain", label: GOAL_LABELS.gain, desc: "A controlled surplus", icon: Activity },
] satisfies { value: Goal; label: string; desc: string; icon: LucideIcon }[];

const TIMELINE_OPTIONS = [
  { value: "patient", label: "Patient", desc: "Slow and low-pressure", icon: Leaf },
  { value: "steady", label: "Steady", desc: "Meaningful progress without over-correction", icon: Target },
  { value: "aggressive", label: "Aggressive", desc: "A tighter plan for a near-term target", icon: Flame },
];

const AGGRESSION_OPTIONS = GOAL_AGGRESSIVENESS_OPTIONS.map((option) => ({
  value: option.value,
  label: option.shortLabel,
  desc: option.description,
  icon:
    option.calorieAdjustmentPct < -0.15
      ? Flame
      : option.calorieAdjustmentPct < 0
        ? Leaf
        : option.calorieAdjustmentPct > 0.1
          ? Flame
          : option.calorieAdjustmentPct > 0
            ? Activity
            : Target,
}));

const FLEXIBILITY_OPTIONS = [
  { value: "structured", label: "Structured", desc: "Give me tighter food lanes", icon: ShieldCheck },
  { value: "balanced", label: "Balanced", desc: "Plan around real life", icon: SlidersHorizontal },
  { value: "flexible", label: "Flexible", desc: "Keep options open when eating out", icon: Sparkles },
];

const DIET_OPTIONS = [
  { value: "none", label: "No preference", icon: Utensils },
  { value: "vegetarian", label: "Vegetarian", icon: Leaf },
  { value: "vegan", label: "Vegan", icon: Leaf },
  { value: "pescatarian", label: "Pescatarian", icon: ChefHat },
  { value: "keto", label: "Keto", icon: Flame },
  { value: "paleo", label: "Paleo", icon: Dumbbell },
];

const GROCERY_BUDGET_OPTIONS = [
  { value: "budget", label: "Budget", desc: "Prioritize lower-cost staples", icon: ShoppingBasket },
  { value: "moderate", label: "Moderate", desc: "Balance cost and variety", icon: Salad },
  { value: "premium", label: "Premium", desc: "Quality and convenience matter most", icon: Sparkles },
];

const COOKING_OPTIONS = [
  { value: "simple", label: "Simple prep", desc: "Minimal cooking, repeatable meals", icon: Utensils },
  { value: "mix", label: "Mix of both", desc: "Cook some, eat out some", icon: ChefHat },
  { value: "cook_often", label: "Cook often", desc: "Recipes and groceries should lead", icon: Salad },
];

const DIET_TASTE_OPTIONS = [
  { value: "mediterranean", label: "Mediterranean", icon: Salad },
  { value: "italian", label: "Italian", icon: ChefHat },
  { value: "mexican", label: "Mexican", icon: Flame },
  { value: "asian", label: "Asian", icon: Utensils },
  { value: "indian", label: "Indian", icon: Sparkles },
  { value: "middle_eastern", label: "Middle Eastern", icon: Leaf },
  { value: "american_comfort", label: "American comfort", icon: HeartPulse },
  { value: "high_protein_bowls", label: "High-protein bowls", icon: Dumbbell },
  { value: "fresh_light", label: "Fresh and light", icon: Salad },
  { value: "spicy", label: "Bold and spicy", icon: Flame },
];

const EXERCISE_METHOD_OPTIONS = [
  { value: "walking", label: "Walking", icon: MapPin },
  { value: "running", label: "Running", icon: Activity },
  { value: "cycling", label: "Cycling", icon: Activity },
  { value: "swimming", label: "Swimming", icon: HeartPulse },
  { value: "weightlifting", label: "Weightlifting", icon: Dumbbell },
  { value: "hiit", label: "HIIT circuits", icon: Flame },
  { value: "yoga", label: "Yoga", icon: Leaf },
  { value: "pilates", label: "Pilates", icon: Sparkles },
  { value: "hiking", label: "Hiking", icon: MapPin },
  { value: "team_sports", label: "Team sports", icon: UserRound },
];

const WORKOUT_TYPE_OPTIONS = [
  { value: "strength", label: "Strength", icon: Dumbbell },
  { value: "cardio", label: "Cardio", icon: Activity },
  { value: "mobility", label: "Mobility", icon: HeartPulse },
  { value: "sports", label: "Sports", icon: Flame },
  { value: "classes", label: "Classes", icon: UserRound },
  { value: "trainer", label: "Trainer plan", icon: ShieldCheck },
];

const WORKOUT_LOCATION_OPTIONS = [
  { value: "gym", label: "Gym", desc: "Commercial gym equipment", icon: Dumbbell },
  { value: "home", label: "Home", desc: "Home setup or bodyweight", icon: UserRound },
  { value: "outdoors", label: "Outdoors", desc: "Walk, run, bike, sport", icon: MapPin },
  { value: "gym_home", label: "Gym + home", desc: "Flexible training locations", icon: Activity },
];

const CHECK_IN_OPTIONS = [
  { value: "event_driven", label: "Only when useful", desc: "Nudges after missed meals, overages, or workouts", icon: Sparkles },
  { value: "daily", label: "Daily", desc: "One daily review prompt", icon: CalendarDays },
  { value: "weekly", label: "Weekly", desc: "A weekly trend check-in", icon: Clock3 },
];

const COACH_STYLE_OPTIONS = [
  { value: "direct_supportive", label: "Direct + supportive", desc: "Clear next moves, no judgment", icon: Target },
  { value: "data_first", label: "Data first", desc: "Show the why behind recommendations", icon: BarChart3 },
  { value: "encouraging", label: "Encouraging", desc: "More reassurance and habit language", icon: HeartPulse },
];

export default function OnboardingPage() {
  const preview = usePreviewIdentity();
  const expectedOwner = useSessionOwner();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [maxStepReached, setMaxStepReached] = useState(0);
  const [data, setData] = useState<OnboardingData>(INITIAL_DATA);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [goalConfirmation, setGoalConfirmation] = useState<GoalChangeConfirmation | null>(null);
  const [goalConfirmationRenewed, setGoalConfirmationRenewed] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [isNewUserPreview, setIsNewUserPreview] = useState(false);
  const [draftStorageKey, setDraftStorageKey] = useState<string | null>(null);
  const [draftMode, setDraftMode] = useState<StoredDocumentMode>("loading");
  const [draftLoadAttempt, setDraftLoadAttempt] = useState(0);
  const hydrated = useRef(false);
  const urlSynced = useRef(false);
  const stepRef = useRef(0);
  const draftWriteVersion = useRef(0);
  const draftUserIdRef = useRef<string | null>(null);

  const { units: savedUnits } = useUnits();
  const [bodyUnits, setBodyUnits] = useState<UnitSystem | null>(null);
  const shownUnits = bodyUnits ?? savedUnits;
  const totalSteps = STEP_META.length;
  const currentStep = STEP_META[step];
  const stepId: StepId = currentStep.id;
  const chapterNow = chapterPosition(stepId);
  const chapterBars = chapterFill(STEP_META.map((meta) => meta.id), step);
  useEffect(() => {
    stepRef.current = step;
  }, [step]);
  const stepIndexOf = (id: string) => STEP_META.findIndex((meta) => meta.id === id);
  const [celebration, setCelebration] = useState<{
    macros: { calories: number; protein: number; carbs: number; fat: number };
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let resetRequested = new URLSearchParams(window.location.search).get("reset") === "1";
    let readController: AbortController | null = null;
    const identityGate = createIdentityRequestGate();
    const params = new URLSearchParams(window.location.search);
    const newUserPreview = preview && (
      params.get("preview") === "new-user" ||
      window.localStorage.getItem(PREVIEW_KIND_STORAGE_KEY) === "new-user"
    );
    const authorityMode = resolveStorageAuthorityMode(preview, hasSupabaseConfig());
    const storageKey = onboardingDraftStorageKey(PREVIEW_IDENTITY_SCOPE);

    function clearVisibleDraft() {
      draftWriteVersion.current += 1;
      hydrated.current = false;
      setStep(0);
      setMaxStepReached(0);
      setData(INITIAL_DATA);
      setBodyUnits(null);
      setResumed(false);
      setCelebration(null);
    }

    function applySavedDraft(saved: PersistedProgress | null, previewMode: boolean) {
      if (saved?.data) {
        setData({
          ...INITIAL_DATA,
          ...saved.data,
          goalTimeline: normalizeGoalTimeline(saved.data.goalTimeline),
          allergies: normalizeAllergies(saved.data.allergies),
        });
      }
      if (saved?.units === "metric" || saved?.units === "imperial") setBodyUnits(saved.units);
      if (saved && typeof saved.step === "number") {
        const resumedIndex = STEP_META.findIndex((meta) => meta.id === resumeStepId(saved));
        const restoredStep = Math.max(resumedIndex, 0);
        // A reload after browser Back stays on the earlier question it showed.
        const shownIndex = STEP_META.findIndex((meta) => meta.id === urlStepId());
        setStep(shownIndex >= 0 && shownIndex <= restoredStep ? shownIndex : restoredStep);
        setMaxStepReached(restoredStep);
        setResumed(true);
      } else if (previewMode) {
        const completed = readPreviewOnboardingOverride()?.data;
        if (completed) {
          setData((previous) => ({
            ...previous,
            ...(completed.displayName ? { displayName: completed.displayName } : {}),
            ...(completed.dateOfBirth ? { dateOfBirth: completed.dateOfBirth } : {}),
          }));
        }
      }
    }

    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    if (authorityMode !== "server") {
      const frame = requestAnimationFrame(() => {
        setIsNewUserPreview(newUserPreview);
        if (authorityMode === "preview") {
          clearVisibleDraft();
          if (resetRequested) {
            window.localStorage.removeItem(storageKey);
            if (newUserPreview) {
              window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
              writePreviewKindCookie("new-user");
              window.history.replaceState(null, "", "/app/onboarding?preview=new-user");
            } else {
              dropResetParam();
            }
          }
          const raw = resetRequested ? null : window.localStorage.getItem(storageKey);
          applySavedDraft(raw ? (JSON.parse(raw) as PersistedProgress) : null, true);
          setDraftStorageKey(storageKey);
          setDraftMode("preview");
          setError(null);
          hydrated.current = true;
          return;
        }

        clearVisibleDraft();
        draftUserIdRef.current = null;
        setDraftStorageKey(null);
        setDraftMode("signed-out");
        setError("Secure onboarding storage is unavailable. Refresh after the connection is restored.");
        hydrated.current = true;
      });
      return () => cancelAnimationFrame(frame);
    }

    const supabase = createClient();
    async function syncUser(userId: string | null) {
      const token = identityGate.transition(userId);
      readController?.abort();
      readController = new AbortController();
      clearVisibleDraft();
      draftUserIdRef.current = userId;
      setDraftStorageKey(null);
      setError(null);

      if (!userId) {
        setDraftMode("signed-out");
        setError("Your session expired. Sign in again to save onboarding progress.");
        hydrated.current = true;
        return;
      }

      setDraftMode("loading");
      try {
        let saved: PersistedProgress | null = null;
        if (resetRequested) {
          const response = await fetch("/api/user-state/onboarding-draft", {
            method: "DELETE",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ expectedUserId: userId }),
            signal: readController.signal,
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(body.error ?? "Unable to reset saved onboarding progress.");
          assertAuthenticatedResponseOwner(body, userId);
          resetRequested = false;
          dropResetParam();
        } else {
          const response = await fetch("/api/user-state/onboarding-draft", {
            cache: "no-store",
            signal: readController.signal,
          });
          const body = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(body.error ?? "Unable to load onboarding progress.");
          assertAuthenticatedResponseOwner(body, userId);
          saved = (body.draft as PersistedProgress | null | undefined) ?? null;
        }
        if (cancelled || !identityGate.isCurrent(token)) return;
        applySavedDraft(saved, false);
        setDraftMode(draftModeAfterLoad(true));
      } catch (hydrateError) {
        if (
          cancelled ||
          !identityGate.isCurrent(token) ||
          (hydrateError instanceof Error && hydrateError.name === "AbortError")
        ) return;
        setDraftMode(draftModeAfterLoad(false));
        setError(hydrateError instanceof Error ? hydrateError.message : "Unable to load onboarding progress.");
      } finally {
        if (!cancelled && identityGate.isCurrent(token)) hydrated.current = true;
      }
    }

    const unsubscribe = subscribeAuthenticatedUserIds(
      supabase as unknown as Parameters<typeof subscribeAuthenticatedUserIds>[0],
      (userId) => { void syncUser(userId); },
      () => {
        if (cancelled) return;
        setDraftMode(draftModeAfterLoad(false));
        setError(`${IDENTITY_UNCONFIRMED_NOTICE}.`);
      },
    );
    return () => {
      cancelled = true;
      identityGate.transition(null);
      draftWriteVersion.current += 1;
      readController?.abort();
      unsubscribe();
    };
  }, [preview, totalSteps, draftLoadAttempt]);

  useEffect(() => {
    if (!documentSaveTarget(draftMode) || urlSynced.current) return;
    urlSynced.current = true;
    const id = STEP_META[step].id;
    if (urlStepId() === id) return;
    const shown = urlStepId();
    // Arriving without a step in the URL is a fresh visit: older entries in
    // this tab are not setup questions, so the trail starts over.
    if (shown !== id) {
      writeTrail({ ids: [id], pos: 0 });
      window.history.replaceState(window.history.state, "", setupUrl(id));
      return;
    }
    writeTrail(readTrail(id));
  }, [draftMode, step]);

  useEffect(() => {
    function onPopState() {
      const id = urlStepId();
      const index = STEP_META.findIndex((meta) => meta.id === id);
      if (!id || index < 0) return;
      const trail = readTrail(STEP_META[stepRef.current].id);
      if (trail.ids[trail.pos - 1] === id) trail.pos -= 1;
      else if (trail.ids[trail.pos + 1] === id) trail.pos += 1;
      writeTrail(trail.ids[trail.pos] === id ? trail : { ids: [id], pos: 0 });
      setError(null);
      setStep(index);
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function showStep(index: number) {
    const id = STEP_META[index].id;
    const trail = readTrail(STEP_META[step].id);
    writeTrail({ ids: [...trail.ids.slice(0, trail.pos + 1), id], pos: trail.pos + 1 });
    setStep(index);
    window.history.pushState(null, "", setupUrl(id));
  }

  // Preview progress stays browser-only. Authenticated progress is saved
  // through the user-scoped API and never falls back to localStorage.
  useEffect(() => {
    if (!hydrated.current) return;
    const payload: PersistedProgress = { step, stepId: STEP_META[step].id, data, units: bodyUnits ?? undefined };
    const saveTarget = documentSaveTarget(draftMode);
    if (saveTarget === "browser" && draftStorageKey) {
      try {
        window.localStorage.setItem(draftStorageKey, JSON.stringify(payload));
      } catch {
        // Preview can continue in memory when storage is blocked.
      }
      return;
    }
    if (saveTarget !== "server") return;
    const version = ++draftWriteVersion.current;
    const timer = setTimeout(() => {
      void saveServerDraft(payload).then((saved) => {
        if (!saved && draftWriteVersion.current === version) {
          setError("Your latest onboarding change was not saved. Check your connection and try again.");
        }
      });
    }, 450);
    return () => clearTimeout(timer);
  }, [step, data, bodyUnits, draftStorageKey, draftMode]);

  const previewMacros = useMemo(() => getPreviewMacros(data), [data]);
  // The running estimate shows once body and activity are known; until the
  // goal is answered it assumes maintain, as the mock's About you 5 of 5 does.
  const planMacros = useMemo(() => getPreviewMacros(data.goal ? data : { ...data, goal: "maintain" }), [data]);

  async function saveServerDraft(payload: PersistedProgress): Promise<boolean> {
    const expectedUserId = draftUserIdRef.current;
    if (!expectedUserId) return false;
    try {
      const response = await fetch("/api/user-state/onboarding-draft", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ draft: payload, expectedUserId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return false;
      assertAuthenticatedResponseOwner(body, expectedUserId);
      return draftUserIdRef.current === expectedUserId;
    } catch {
      return false;
    }
  }

  async function clearProgress(): Promise<boolean> {
    draftWriteVersion.current += 1;
    if (documentSaveTarget(draftMode) === "browser") {
      try {
        if (draftStorageKey) window.localStorage.removeItem(draftStorageKey);
      } catch {
        // Preview storage cleanup is best effort.
      }
      return true;
    }
    if (documentSaveTarget(draftMode) !== "server") return false;
    const expectedUserId = draftUserIdRef.current;
    if (!expectedUserId) return false;
    try {
      const response = await fetch("/api/user-state/onboarding-draft", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ expectedUserId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) return false;
      assertAuthenticatedResponseOwner(body, expectedUserId);
      return draftUserIdRef.current === expectedUserId;
    } catch {
      return false;
    }
  }

  async function handleSkip() {
    if (documentSaveTarget(draftMode) === "server") {
      const saved = await saveServerDraft({ step, stepId: STEP_META[step].id, data, units: bodyUnits ?? undefined });
      if (!saved) {
        setError("We couldn't save your progress. Try again before leaving setup.");
        return;
      }
    }
    router.push("/app/dashboard");
  }

  function update<K extends keyof OnboardingData>(key: K, value: OnboardingData[K]) {
    setData((prev) => ({ ...prev, [key]: value }));
  }

  function toggleAllergy(allergy: string) {
    setData((prev) => ({
      ...prev,
      allergies: toggleAllergySelection(prev.allergies, allergy),
    }));
  }

  function toggleWorkoutType(workoutType: string) {
    setData((prev) => ({
      ...prev,
      preferredWorkoutTypes: prev.preferredWorkoutTypes.includes(workoutType)
        ? prev.preferredWorkoutTypes.filter((item) => item !== workoutType)
        : [...prev.preferredWorkoutTypes, workoutType],
    }));
  }

  function toggleListValue(key: "dietTastes" | "favoriteExerciseMethods", value: string) {
    setData((prev) => ({
      ...prev,
      [key]: prev[key].includes(value)
        ? prev[key].filter((item) => item !== value)
        : [...prev[key], value],
    }));
  }

  function canProceed(): boolean {
    switch (stepId) {
      case "birthday":
        return !!data.dateOfBirth;
      case "biology":
        return !!data.gender;
      case "body":
        return !!data.heightIn && !!data.weightLb && Number(data.heightIn) >= 36 && Number(data.weightLb) >= 60;
      case "activity":
        return !!data.activityLevel;
      case "goal":
        return !!data.goal;
      case "pace":
        return !!data.goalTimeline;
      case "style":
        return !!data.nutritionAggressiveness;
      case "flexibility":
        return !!data.dietFlexibility;
      case "budget":
        return !!data.groceryBudget && !!data.cookingHabits;
      case "workouts":
        return data.preferredWorkoutTypes.length > 0;
      case "location":
        return !!data.workoutLocation;
      case "check-ins":
        return !!data.checkInPreference;
      case "coach":
        return !!data.coachStyle;
      case "plan":
        return !!previewMacros;
      default:
        return true;
    }
  }

  function proceedHint(): string | null {
    if (canProceed()) return null;
    switch (stepId) {
      case "birthday":
        return "Add your birthday to continue.";
      case "biology":
        return "Choose an option to continue.";
      case "body":
        return shownUnits === "metric"
          ? "Enter your height (92 cm or more) and weight (27.3 kg or more) to continue."
          : "Enter your height (3 ft or more) and weight (60 lb or more) to continue.";
      case "activity":
        return "Choose your activity level to continue.";
      case "goal":
        return "Pick a goal to continue.";
      case "pace":
        return "Pick a timeline to continue.";
      case "workouts":
        return "Pick at least one workout type to continue.";
      case "style":
      case "flexibility":
      case "budget":
      case "location":
      case "check-ins":
      case "coach":
        return "Choose an option to continue.";
      default:
        return null;
    }
  }

  async function next() {
    if (step < totalSteps - 1 && canProceed()) {
      const nextStep = step + 1;
      if (documentSaveTarget(draftMode) === "server") {
        const saved = await saveServerDraft({ step: nextStep, stepId: STEP_META[nextStep].id, data, units: bodyUnits ?? undefined });
        if (!saved) {
          setError("We couldn't save this step. Check your connection and try again.");
          return;
        }
      }
      setError(null);
      showStep(nextStep);
      setMaxStepReached((reached) => Math.max(reached, nextStep));
    }
  }

  function back() {
    if (step <= 0) return;
    const previousId = STEP_META[step - 1].id;
    const trail = readTrail(STEP_META[step].id);
    if (trail.ids[trail.pos - 1] === previousId) {
      window.history.back();
      return;
    }
    trail.ids[trail.pos] = previousId;
    writeTrail(trail);
    setStep(step - 1);
    window.history.replaceState(window.history.state, "", setupUrl(previousId));
  }

  async function handleComplete(confirmation?: GoalChangeConfirmation) {
    if (!data.gender || !data.heightIn || !data.weightLb || !data.activityLevel || !data.goal || !data.dateOfBirth) {
      setError("Please complete all required fields.");
      return;
    }

    setSaving(true);
    setError(null);

    const age = calculateAge(data.dateOfBirth);
    const heightCm = inchesToCm(Number(data.heightIn));
    const weightKg = poundsToKg(Number(data.weightLb));
    // A confirmed save reuses the exact targets the confirmation was issued for.
    const macros = confirmation?.targets ?? calculateMacroTargets({
      gender: data.gender as Gender,
      weightKg,
      heightCm,
      age,
      activityLevel: data.activityLevel as ActivityLevel,
      goal: data.goal as Goal,
      goalAggressiveness: intensityForGoal(data.goal as Goal, data.nutritionAggressiveness),
    });
    const preferencesJson = buildOnboardingPreferences(data, shownUnits);

    if (preview) {
      try {
        writePreviewOnboardingOverride({
          completedAt: new Date().toISOString(),
          data,
          macros,
        });
        window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
        writePreviewKindCookie("new-user");
      } catch {
        // Local-only preview completion can still continue without storage.
      }
      await clearProgress();
      setSaving(false);
      setCelebration({ macros });
      return;
    }

    const supabase = createClient();
    const owner = await confirmSessionOwner(expectedOwner, supabase);

    if (!owner.ok) {
      setGoalConfirmation(null);
      setError(owner.reason === "unavailable" ? IDENTITY_UNAVAILABLE_MESSAGE : "Your session changed. Please log in again.");
      setSaving(false);
      return;
    }

    const profileValues = {
      display_name: normalizeDisplayName(data.displayName),
      date_of_birth: data.dateOfBirth,
      gender: data.gender,
      height_cm: heightCm,
      weight_kg: weightKg,
      activity_level: data.activityLevel,
      goal: data.goal,
      dietary_preference: data.dietaryPreference,
      allergies: normalizeAllergies(data.allergies),
      meals_per_day: data.mealsPerDay,
      experience_level: data.experienceLevel,
      calorie_target: macros.calories,
      protein_target: macros.protein,
      carbs_target: macros.carbs,
      fat_target: macros.fat,
      onboarding_complete: true,
      preferences_jsonb: preferencesJson,
    };

    try {
      await updateProfileAndVerify(
        supabase as unknown as ProfileUpdateClient,
        owner.userId,
        profileValues,
        undefined,
        confirmation?.token ?? undefined
      );
    } catch (saveError) {
      if (saveError instanceof GoalChangeConfirmationRequiredError) {
        // Nothing was saved. A second request while confirming means the first
        // confirmation expired or the stored targets moved, so show the new one.
        setGoalConfirmation(saveError.confirmation);
        setGoalConfirmationRenewed(confirmation !== undefined);
      } else {
        setGoalConfirmation(null);
        setError(saveError instanceof Error ? saveError.message : "Profile save failed.");
      }
      setSaving(false);
      return;
    }
    setGoalConfirmation(null);

    const cleared = await clearProgress();
    if (!cleared) {
      setError("Your profile was saved, but setup cleanup failed. Try again before leaving this page.");
      setSaving(false);
      return;
    }
    router.push("/app/dashboard?setup=complete");
    router.refresh();
  }


  if (draftMode === "failed") {
    return (
      <div className="min-h-full">
        <div className="px-4 pt-2 md:px-9 md:pt-8">
          <section role="alert" className="max-w-2xl">
            <h1 className="type-display text-ink">Your setup progress did not load</h1>
            <p className="mt-1.5 text-sm leading-normal text-ink-muted md:text-[15px]">
              {error ?? "Unable to load onboarding progress."} Setup is paused so nothing saved to
              your account is overwritten.
            </p>
            <Button
              variant="secondary"
              size="lg"
              className="mt-6 w-full sm:w-auto"
              onClick={() => setDraftLoadAttempt((attempt) => attempt + 1)}
            >
              Try again
            </Button>
          </section>
        </div>
      </div>
    );
  }

  if (celebration) {
    return (
      <div className="min-h-full">
        <header className="sticky top-0 z-40 flex min-h-13 items-center gap-1 bg-page pl-[max(env(safe-area-inset-left),1rem)] pr-[max(env(safe-area-inset-right),0.5rem)] pt-[calc(env(safe-area-inset-top,0px)+0.25rem)] lg:min-h-18 lg:border-b lg:border-hairline lg:px-9 lg:pt-0">
          <Logo href="" size="md" />
          <span aria-hidden="true" className="min-w-0 flex-1" />
          <SessionModeTag session={preview ? "preview" : "authenticated"} testId="session-mode-label-setup-done" />
          <UserMenu session={preview ? "preview" : "authenticated"} />
        </header>
        <div className="max-w-2xl px-4 pt-2 md:px-9 md:pt-8">
          {/* The payoff screen. Content lands in sequence — seal, headline,
              target — so it reads as a reveal rather than a form that
              happened to change. All delays are transitions/animations, which
              the global prefers-reduced-motion rule collapses to ~0ms. */}
          <section className="animate-in fade-in slide-in-from-bottom-3 duration-500 ease-out-soft">
            <span className="animate-in zoom-in flex size-12 items-center justify-center rounded-full bg-primary-700 text-white duration-700 ease-out-soft">
              <Check className="size-6" strokeWidth={2.5} />
            </span>
            <p className="type-eyebrow animate-in fade-in mt-5 text-primary-700 delay-150 duration-500 fill-mode-both">
              Setup complete
            </p>
            <h1 className="type-display animate-in fade-in slide-in-from-bottom-2 mt-2 text-ink delay-200 duration-500 ease-out-soft fill-mode-both">
              {data.displayName ? `You're set, ${data.displayName}.` : "You're all set."}
            </h1>
            <p className="animate-in fade-in mt-1.5 max-w-xl text-sm leading-normal text-ink-muted delay-300 duration-500 fill-mode-both md:text-[15px]">
              Your plan is live. The dashboard, coach, and meal suggestions now
              use these targets.
            </p>
            <FuelCard
              eyebrow="Daily calorie target"
              macros={celebration.macros}
              className="animate-in fade-in slide-in-from-bottom-2 mt-6 delay-300 duration-500 ease-out-soft fill-mode-both"
            />
            <Button
              size="lg"
              className="mt-6 w-full sm:w-auto"
              onClick={() => router.push("/app/dashboard?setup=complete")}
            >
              Open your dashboard
              <ArrowRight className="h-4 w-4" />
            </Button>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className={cn(PINNED_BAR_VARS, "flex min-h-full flex-col")}>
      <SetupHeader
        bars={chapterBars}
        currentChapter={chapterNow?.chapterIndex ?? -1}
        isUnlocked={(chapterIndex) => stepIndexOf(SETUP_CHAPTERS[chapterIndex].steps[0]) <= maxStepReached}
        onChapter={(chapterIndex) => showStep(stepIndexOf(SETUP_CHAPTERS[chapterIndex].steps[0]))}
        onBack={step > 0 ? back : undefined}
        onExit={handleSkip}
        session={preview ? "preview" : "authenticated"}
        stepLabel={`Step ${step + 1} of ${totalSteps}`}
      />
      {/* One grid so the pinned bar's sticky range is the whole page: on the
          phone it stays put while the question scrolls; on desktop it sits
          under the question column. */}
      <div
        onFocus={keepFocusedFieldClear}
        className={cn("mx-auto grid w-full max-w-[62rem] flex-1 gap-x-14 max-md:grid-rows-[1fr_auto] gap-y-6 px-4 pt-3 md:grid-cols-[minmax(0,1fr)_336px] md:grid-rows-[auto_1fr] md:px-9 md:pt-12", PINNED_BAR_PULL)}
      >
        <div className="min-w-0 md:col-start-1 md:row-start-1">
          {isNewUserPreview && step === 0 && (
            <p className="mb-5 flex items-start gap-2.5 rounded-inner border border-hairline bg-surface px-4 py-3 text-sm leading-normal text-ink-muted">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-700" strokeWidth={2} />
              <span className="min-w-0">
                New-user preview mode: complete the intake exactly like a first-time
                user. Answers stay in this browser only and never write to
                production accounts.
              </span>
            </p>
          )}

          {resumed && step > 0 && (
            <p role="status" className="mb-3 flex items-center gap-1.5 text-[13px] text-ink-muted">
              <Clock3 aria-hidden="true" className="size-3.5 shrink-0 text-primary-700" strokeWidth={2} />
              Picked up where you left off.
            </p>
          )}

          {chapterNow && (
            <p className="type-eyebrow mb-2 text-primary-700">
              {chapterNow.chapter.label} · {chapterNow.position} of {chapterNow.count}
            </p>
          )}

          <div>
            {stepId === "welcome" && <WelcomeStep />}
            {stepId === "name" && (
              <StepWrapper
                title="What should your coach call you?"
                subtitle="This is optional, but it makes the app feel more personal."
              >
                <Input
                  type="text"
                  value={data.displayName}
                  onChange={(event) => update("displayName", event.target.value)}
                  placeholder="Maya"
                  autoFocus
                  className={FIELD_CLEARANCE}
                />
                <InsightRow icon={UserRound} title="Coach tone" body="Your name only personalizes in-app guidance. You can change it later in Profile." />
              </StepWrapper>
            )}
            {stepId === "birthday" && (
              <StepWrapper
                title="When were you born?"
                subtitle="Age helps estimate your resting burn without asking you to do math."
              >
                <BirthdaySelector
                  value={data.dateOfBirth}
                  onChange={(value) => update("dateOfBirth", value)}
                />
                <InsightRow icon={CalendarDays} title="Why it matters" body="This feeds the same metabolism estimate used for your dashboard targets." />
              </StepWrapper>
            )}
            {stepId === "biology" && (
              <StepWrapper
                title="Which biology should targets use?"
                subtitle="FuelWell uses this only for calorie math and keeps the plan adjustable."
              >
                <div className="grid grid-cols-3 gap-2">
                  {(["male", "female", "other"] as Gender[]).map((gender) => (
                    <Chip
                      key={gender}
                      selected={data.gender === gender}
                      onClick={() => update("gender", gender)}
                      className="w-full"
                    >
                      {capitalize(gender)}
                    </Chip>
                  ))}
                </div>
              </StepWrapper>
            )}
            {stepId === "body" && (
              <StepWrapper
                title="Your height and weight"
                subtitle="These set your starting targets. Change them any time."
              >
                <SegmentedControl
                  label="Units"
                  value={shownUnits}
                  onValueChange={setBodyUnits}
                  options={[
                    { value: "metric", label: "Metric" },
                    { value: "imperial", label: "Imperial" },
                  ]}
                />
                <BodyMeasures
                  units={shownUnits}
                  heightIn={data.heightIn}
                  weightLb={data.weightLb}
                  onHeight={(next) => setData((prev) => ({ ...prev, heightIn: typeof next === "function" ? next(prev.heightIn) : next }))}
                  onWeight={(next) => setData((prev) => ({ ...prev, weightLb: typeof next === "function" ? next(prev.weightLb) : next }))}
                />
              </StepWrapper>
            )}
            {stepId === "activity" && (
              <StepWrapper
                title="How active is a normal week?"
                subtitle="Pick the closest. Your logs refine it later."
              >
                <ListCard>
                  {ACTIVITY_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.activityLevel === option.value}
                      onClick={() => update("activityLevel", option.value)}
                      title={option.label}
                      description={<WeekDots week={option.week} />}
                      aside={option.desc}
                    />
                  ))}
                </ListCard>
              </StepWrapper>
            )}
            {stepId === "goal" && (
              <StepWrapper
                title="What is the main direction?"
                subtitle="This changes the calorie target, not your ability to make flexible choices."
              >
                <ListCard>
                  {GOAL_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.goal === option.value}
                      onClick={() =>
                        // The intensity follows the goal (re-audit B11): a gain never runs on a cut.
                        setData((prev) => ({
                          ...prev,
                          goal: option.value,
                          nutritionAggressiveness: intensityForGoal(option.value, prev.nutritionAggressiveness),
                        }))
                      }
                      title={option.label}
                      description={option.desc}
                    />
                  ))}
                </ListCard>
              </StepWrapper>
            )}
            {stepId === "pace" && (
              <StepWrapper
                title="How quickly would you like to reach it?"
                subtitle="This sets the pace. The coach should always make clear that you can change it later."
              >
                <ListCard>
                  {TIMELINE_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.goalTimeline === option.value}
                      onClick={() => update("goalTimeline", option.value)}
                      title={option.label}
                      description={option.desc}
                    />
                  ))}
                </ListCard>
              </StepWrapper>
            )}
            {stepId === "style" && (
              <StepWrapper
                title="How hard should the plan push?"
                subtitle="This sets the daily calorie gap. You can change it any time."
              >
                <ListCard>
                  {AGGRESSION_OPTIONS.filter(
                    (option) => !data.goal || intensityOptionsForGoal(data.goal).some((fit) => fit.value === option.value),
                  ).map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.nutritionAggressiveness === option.value}
                      onClick={() => update("nutritionAggressiveness", option.value)}
                      title={option.label}
                      description={option.desc}
                    />
                  ))}
                </ListCard>
              </StepWrapper>
            )}
            {stepId === "flexibility" && (
              <StepWrapper
                title="How flexible should eating feel?"
                subtitle="This decides how tightly suggestions stick to the plan."
              >
                <ListCard>
                  {FLEXIBILITY_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.dietFlexibility === option.value}
                      onClick={() => update("dietFlexibility", option.value)}
                      title={option.label}
                      description={option.desc}
                    />
                  ))}
                </ListCard>
              </StepWrapper>
            )}
            {stepId === "diet" && (
              <StepWrapper
                title="Any food style to respect?"
                subtitle="This tunes recipes and coach suggestions without hiding manual logging."
              >
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {DIET_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      selected={data.dietaryPreference === option.value}
                      onClick={() => update("dietaryPreference", option.value)}
                      className="w-full"
                    >
                      {option.label}
                    </Chip>
                  ))}
                </div>
              </StepWrapper>
            )}
            {stepId === "tastes" && (
              <StepWrapper
                title="What do you like eating?"
                subtitle="Pick any. Recipes lead with these."
              >
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  {DIET_TASTE_OPTIONS.map((option) => (
                    <TasteCard
                      key={option.value}
                      label={option.label}
                      subject={TASTE_PLATE_SUBJECTS[option.value]}
                      selected={data.dietTastes.includes(option.value)}
                      onClick={() => toggleListValue("dietTastes", option.value)}
                    />
                  ))}
                </div>
                <section aria-labelledby="onb-foods-love" className="space-y-3 pt-2">
                  <h2 id="onb-foods-love" className="text-base font-bold text-ink">Which foods do you love?</h2>
                  <Input
                    label="Foods you love, optional"
                    type="text"
                    value={data.foodsLove}
                    onChange={(event) => update("foodsLove", event.target.value)}
                    placeholder="Greek yogurt, steak, berries"
                    className={FIELD_CLEARANCE}
                  />
                </section>
              </StepWrapper>
            )}
            {stepId === "allergies" && (
              <StepWrapper
                title="Any allergies to flag?"
                subtitle="Select anything Coach should treat as a hard constraint."
              >
                <div className="flex flex-wrap gap-2">
                  {ALLERGY_OPTIONS.map((allergy) => (
                    <Chip
                      key={allergy}
                      selected={allergy === "None" ? data.allergies.length === 0 : data.allergies.includes(allergy)}
                      onClick={() => toggleAllergy(allergy)}
                      className="px-4"
                    >
                      {allergy}
                    </Chip>
                  ))}
                </div>
                <section aria-labelledby="onb-avoid" className="space-y-3 pt-2">
                  <h2 id="onb-avoid" className="text-base font-bold text-ink">Anything you avoid or dislike?</h2>
                  <Input
                    label="Foods you avoid or dislike, optional"
                    type="text"
                    value={data.foodsAvoid}
                    onChange={(event) => update("foodsAvoid", event.target.value)}
                    placeholder="Mushrooms, spicy food"
                    className={FIELD_CLEARANCE}
                  />
                </section>
              </StepWrapper>
            )}
            {stepId === "budget" && (
              <StepWrapper
                title="What grocery budget suits you?"
                subtitle="Groceries and recipes are sized to it."
              >
                <ListCard>
                  {GROCERY_BUDGET_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.groceryBudget === option.value}
                      onClick={() => update("groceryBudget", option.value)}
                      title={option.label}
                      description={option.desc}
                    />
                  ))}
                </ListCard>
                <section aria-labelledby="onb-cooking" className="space-y-3 pt-2">
                  <h2 id="onb-cooking" className="text-base font-bold text-ink">How much do you cook?</h2>
                  <ListCard>
                    {COOKING_OPTIONS.map((option) => (
                      <OptionRow
                        key={option.value}
                        selected={data.cookingHabits === option.value}
                        onClick={() => update("cookingHabits", option.value)}
                        title={option.label}
                        description={option.desc}
                      />
                    ))}
                  </ListCard>
                </section>
              </StepWrapper>
            )}
            {stepId === "workouts" && (
              <StepWrapper
                title="What types of workouts do you prefer?"
                subtitle="Choose all that apply. This helps Coach recommend movement you will actually do."
              >
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {WORKOUT_TYPE_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      selected={data.preferredWorkoutTypes.includes(option.value)}
                      onClick={() => toggleWorkoutType(option.value)}
                      className="w-full"
                    >
                      {option.label}
                    </Chip>
                  ))}
                </div>
              </StepWrapper>
            )}
            {stepId === "methods" && (
              <StepWrapper
                title="Which ways of moving do you enjoy most?"
                subtitle="Pick your favorites. Workout recommendations start from movement you already like."
              >
                <div className="flex flex-wrap gap-2">
                  {EXERCISE_METHOD_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      selected={data.favoriteExerciseMethods.includes(option.value)}
                      onClick={() => toggleListValue("favoriteExerciseMethods", option.value)}
                      className="px-4"
                    >
                      {option.label}
                    </Chip>
                  ))}
                </div>
                <InsightRow
                  icon={Flame}
                  title="Optional but powerful"
                  body="Favorites shape the movement plan; the workout library stays fully open."
                />
              </StepWrapper>
            )}
            {stepId === "location" && (
              <StepWrapper
                title="Where do you train?"
                subtitle="Workouts are built for the equipment there."
              >
                <ListCard>
                  {WORKOUT_LOCATION_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.workoutLocation === option.value}
                      onClick={() => update("workoutLocation", option.value)}
                      title={option.label}
                      description={option.desc}
                    />
                  ))}
                </ListCard>
              </StepWrapper>
            )}
            {stepId === "check-ins" && (
              <StepWrapper
                title="When should Coach check in?"
                subtitle="You can change this in Settings."
              >
                <ListCard>
                  {CHECK_IN_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.checkInPreference === option.value}
                      onClick={() => update("checkInPreference", option.value)}
                      title={option.label}
                      description={option.desc}
                    />
                  ))}
                </ListCard>
              </StepWrapper>
            )}
            {stepId === "coach" && (
              <StepWrapper
                title="How should Coach talk to you?"
                subtitle="You can change this in Settings."
              >
                <ListCard>
                  {COACH_STYLE_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.coachStyle === option.value}
                      onClick={() => update("coachStyle", option.value)}
                      title={option.label}
                      description={option.desc}
                    />
                  ))}
                </ListCard>
              </StepWrapper>
            )}
            {stepId === "plan" && (
              <StepWrapper
                title="Review your starting plan"
                subtitle="This is the first estimate. The dashboard and coach can tune it as real logs come in."
              >
                {previewMacros ? (
                  <div className="space-y-4">
                    <FuelCard eyebrow="Starting calorie target" macros={previewMacros} />
                    <ListCard as="ul">
                      <SummaryPill label="Goal" value={data.goal ? capitalize(`${data.goal} weight`) : "Unset"} />
                      <SummaryPill label="Activity" value={data.activityLevel ? formatActivity(data.activityLevel) : "Unset"} />
                      <SummaryPill label="Style" value={formatOption(AGGRESSION_OPTIONS, data.nutritionAggressiveness)} />
                      <SummaryPill label="Timeline" value={formatOption(TIMELINE_OPTIONS, data.goalTimeline)} />
                      <SummaryPill label="Flexibility" value={formatOption(FLEXIBILITY_OPTIONS, data.dietFlexibility)} />
                      <SummaryPill label="Diet" value={formatDiet(data.dietaryPreference)} />
                      {data.allergies.length > 0 && (
                        <li className={cn(listRowClassName(), "text-sm font-semibold text-ink")}>
                          <ShieldCheck
                            className="size-4 shrink-0 text-rose-700"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span className="min-w-0">Allergies flagged: {data.allergies.join(", ")}</span>
                        </li>
                      )}
                    </ListCard>
                  </div>
                ) : (
                  <p className="flex items-start gap-2.5 rounded-inner border border-rose-100 bg-rose-50 px-4 py-3 text-sm leading-normal text-rose-700">
                    <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
                    <span className="min-w-0">
                      Missing required info. Go back and complete the highlighted steps.
                    </span>
                  </p>
                )}
                {error && (
                  <p
                    role="alert"
                    className="rounded-inner border border-rose-100 bg-rose-50 px-4 py-3 text-sm leading-normal text-rose-700"
                  >
                    {error}
                  </p>
                )}
              </StepWrapper>
            )}
          </div>
        </div>

        <aside className="hidden min-w-0 md:col-start-2 md:row-span-2 md:row-start-1 md:block">
          <PlanPreview macros={planMacros} />
        </aside>

        <div
          data-pinned-bar
          className={cn(
            PINNED_BAR_OFFSET,
            "sticky z-30 -mx-4 self-end border-t border-hairline bg-page px-4 pt-3 pb-[calc(0.75rem+var(--onb-bar-safe))] md:z-10 md:border-t-0 md:col-start-1 md:row-start-2 md:mx-0 md:self-start md:px-0",
            // A z above the tab bar also clears the dialog scrim and the user
            // menu panel, so the bar steps aside while either is open.
            "max-md:[body:has([role=menu])_&]:invisible",
            goalConfirmation !== null && "max-md:invisible"
          )}
        >
          {proceedHint() ? (
            <p aria-live="polite" className="mb-2.5 text-[13px] leading-snug text-ink-muted md:text-right">
              {proceedHint()}
            </p>
          ) : stepId === "tastes" ? (
            <p aria-live="polite" className="mb-2.5 flex items-baseline justify-between gap-3 text-sm text-ink-muted">
              <span className="shrink-0 font-bold text-ink">
                {data.dietTastes.length === 0 ? "None picked yet" : `${data.dietTastes.length} picked`}
              </span>
              <span className="min-w-0 truncate text-right">
                {data.dietTastes.map((value) => formatOption(DIET_TASTE_OPTIONS, value)).join(", ")}
              </span>
            </p>
          ) : (
            planMacros && step > 0 && (
              <p className="mb-2.5 flex items-baseline justify-between gap-3 text-sm text-ink-muted md:hidden">
                Plan so far
                <span>
                  <span className="type-figure text-[19px] text-ink">{planMacros.calories.toLocaleString("en-US")}</span> kcal a day
                </span>
              </p>
            )
          )}
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="secondary" size="lg" onClick={back} className="shrink-0 max-md:hidden">
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
            )}

            {step < totalSteps - 1 ? (
              <Button onClick={next} disabled={!canProceed()} size="lg" className="flex-1 md:ml-auto md:min-w-44 md:flex-none">
                {step === 0 ? "Start setup" : "Continue"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={() => handleComplete()} loading={saving} size="lg" className="flex-1 md:ml-auto md:min-w-44 md:flex-none">
                {isNewUserPreview ? "Complete preview setup" : "Complete setup"}
              </Button>
            )}
          </div>
        </div>
      </div>

      <Sheet
        open={goalConfirmation !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setGoalConfirmation(null);
        }}
        eyebrow={<span className="text-accent-700">Needs your confirmation</span>}
        title="Confirm target change"
        description="Finishing setup with these answers makes a large change to your daily targets. Nothing is saved until you confirm."
        closeLabel="Close confirm target change"
        actions={
          <>
            <Button
              size="lg"
              onClick={() => goalConfirmation && handleComplete(goalConfirmation)}
              loading={saving}
            >
              Confirm change
            </Button>
            <Button size="lg" variant="secondary" onClick={() => setGoalConfirmation(null)} disabled={saving}>
              Cancel
            </Button>
          </>
        }
      >
        <ul className="divide-y divide-hairline-soft overflow-hidden rounded-inner border border-hairline">
          {(goalConfirmation?.changes ?? []).map((change) => {
            const [label, value] = change.split(": ");
            return (
              <li key={change} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                <span className="text-sm text-ink-muted">{label}</span>
                <span className="text-sm font-bold text-ink">{value}</span>
              </li>
            );
          })}
        </ul>
        {goalConfirmationRenewed && (
          <p role="status" className="mt-3 text-sm leading-normal text-ink-muted">
            That confirmation is no longer valid. Review the change again.
          </p>
        )}
      </Sheet>
    </div>
  );
}

// Keyboard focus does not scroll a control that is inside the scroll area but
// under the pinned bar, so nudge it clear of the bar.
function keepFocusedFieldClear(event: React.FocusEvent<HTMLElement>) {
  const target = event.target;
  const bar = event.currentTarget.querySelector("[data-pinned-bar]");
  if (!bar || bar.contains(target)) return;
  const overlap = target.getBoundingClientRect().bottom - bar.getBoundingClientRect().top;
  if (overlap > 0) target.closest("#fw-main-content")?.scrollBy({ top: overlap + 16 });
}

const BIRTHDAY_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function daysInMonth(year: number, monthIndex: number) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function BirthdaySelector({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const year = parsed ? Number(parsed[1]) : "";
  const monthIndex = parsed ? Number(parsed[2]) - 1 : "";
  const day = parsed ? Number(parsed[3]) : "";

  const latestYear = new Date().getFullYear() - 13;
  const years: number[] = [];
  for (let candidate = latestYear; candidate >= 1930; candidate -= 1) {
    years.push(candidate);
  }
  const dayCount =
    typeof year === "number" && typeof monthIndex === "number"
      ? daysInMonth(year, monthIndex)
      : 31;

  function emit(nextYear: number | "", nextMonth: number | "", nextDay: number | "") {
    if (nextYear === "" || nextMonth === "" || nextDay === "") {
      onChange("");
      return;
    }
    const clampedDay = Math.min(nextDay, daysInMonth(nextYear, nextMonth));
    const month = String(nextMonth + 1).padStart(2, "0");
    onChange(`${nextYear}-${month}-${String(clampedDay).padStart(2, "0")}`);
  }

  const selectClassName =
    cn(
      "h-12 w-full min-w-0 rounded-full border border-hairline-strong bg-surface px-4 text-base text-ink transition-colors duration-150 hover:border-primary-200 focus:border-transparent focus:outline-none focus-visible:outline-none! focus:ring-2 focus:ring-primary-500",
      FIELD_CLEARANCE
    );

  // "September" clips inside a third-width select on a 320px screen, so the
  // month claims the full row until there is width for the three-up layout.
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_0.8fr_1fr]">
      <label className="col-span-2 block sm:col-span-1">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink">Month</span>
        <select
          className={selectClassName}
          value={monthIndex === "" ? "" : monthIndex}
          onChange={(event) =>
            emit(
              year === "" ? latestYear - 17 : year,
              event.target.value === "" ? "" : Number(event.target.value),
              day === "" ? 1 : day
            )
          }
        >
          <option value="">Month</option>
          {BIRTHDAY_MONTHS.map((label, index) => (
            <option key={label} value={index}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink">Day</span>
        <select
          className={selectClassName}
          value={day === "" ? "" : day}
          onChange={(event) =>
            emit(
              year === "" ? latestYear - 17 : year,
              monthIndex === "" ? 0 : monthIndex,
              event.target.value === "" ? "" : Number(event.target.value)
            )
          }
        >
          <option value="">Day</option>
          {Array.from({ length: dayCount }, (_, index) => index + 1).map((candidate) => (
            <option key={candidate} value={candidate}>
              {candidate}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[13px] font-semibold text-ink">Year</span>
        <select
          className={selectClassName}
          value={year === "" ? "" : year}
          onChange={(event) =>
            emit(
              event.target.value === "" ? "" : Number(event.target.value),
              monthIndex === "" ? 0 : monthIndex,
              day === "" ? 1 : day
            )
          }
        >
          <option value="">Year</option>
          {years.map((candidate) => (
            <option key={candidate} value={candidate}>
              {candidate}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function WelcomeStep() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="type-display max-w-2xl text-ink">
          A few answers turn FuelWell into your daily decision system.
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-normal text-ink-muted md:text-[15px]">
          Setup takes a few minutes. You will leave with calorie and macro
          targets, food preferences, and enough context for Coach to make
          useful suggestions immediately.
        </p>
      </div>
      <div className="hidden gap-2 md:grid md:grid-cols-3">
        <MiniMetric icon={Target} label="Targets" value="Calories + macros" />
        <MiniMetric icon={ChefHat} label="Food" value="Diet + allergies" />
        <MiniMetric icon={Sparkles} label="Coach" value="Coach guidance" />
      </div>
    </div>
  );
}

/**
 * Setup's own header (SHL-04): the app navigation is hidden here, so this is
 * the only way out. Phone: back, five chapter bars, Skip. Desktop: the logo,
 * the bars with their chapter names (reached chapters jump back), the sample
 * tag and Save and exit.
 */
function SetupHeader({
  bars,
  currentChapter,
  isUnlocked,
  onChapter,
  onBack,
  onExit,
  session,
  stepLabel,
}: {
  bars: number[];
  currentChapter: number;
  isUnlocked: (chapterIndex: number) => boolean;
  onChapter: (chapterIndex: number) => void;
  onBack?: () => void;
  onExit: () => void;
  session: "preview" | "authenticated";
  stepLabel: string;
}) {
  const meter = (className: string) => (
    <div
      role="progressbar"
      aria-label="Setup progress"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round((bars.reduce((sum, fill) => sum + fill, 0) / bars.length) * 100)}
      aria-valuetext={stepLabel}
      className={className}
    >
      {SETUP_CHAPTERS.map((chapter, index) => (
        <span key={chapter.id} aria-hidden="true" className="block h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-track">
          <span
            className="block h-full rounded-full bg-primary-500 transition-[width] duration-600 ease-out-soft"
            style={{ width: `${bars[index] * 100}%` }}
          />
        </span>
      ))}
    </div>
  );

  return (
    <header className="sticky top-0 z-40 bg-page pl-[max(env(safe-area-inset-left),0.5rem)] pr-[max(env(safe-area-inset-right),0.5rem)] pt-[calc(env(safe-area-inset-top,0px)+0.25rem)] lg:border-b lg:border-hairline lg:px-9 lg:pt-0">
      {/* The logo, sample tag and account menu stay while the tab bar is
          hidden (NAV-API), so setup keeps a way to sign out. */}
      <div className="flex min-h-11 items-center gap-1 pl-2 lg:hidden">
        <Logo href="" size="sm" />
        <span aria-hidden="true" className="min-w-0 flex-1" />
        <SessionModeTag session={session} testId="session-mode-label-setup" />
        <UserMenu session={session} />
      </div>
      <div className="flex min-h-13 items-center gap-2 lg:hidden">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label="Previous question"
            className="fw-press flex size-11 shrink-0 items-center justify-center rounded-full text-primary-800"
          >
            <ArrowLeft aria-hidden="true" className="size-5" strokeWidth={2.2} />
          </button>
        ) : (
          <span aria-hidden="true" className="size-11 shrink-0" />
        )}
        {meter("flex min-w-0 flex-1 gap-1.5")}
        <button
          type="button"
          onClick={onExit}
          className="fw-press min-h-11 shrink-0 rounded-full px-3 text-[15px] font-bold text-primary-800"
        >
          Skip
        </button>
      </div>

      <div className="mx-auto hidden h-18 max-w-[80rem] items-center gap-4 lg:flex xl:gap-8">
        <Logo href="" size="md" />
        <nav aria-label="Setup chapters" className="min-w-0 flex-1">
          {meter("flex gap-3")}
          <ol className="mt-1.5 flex gap-3">
            {SETUP_CHAPTERS.map((chapter, index) => {
              const unlocked = isUnlocked(index);
              const current = index === currentChapter;
              return (
                <li key={chapter.id} className="min-w-0 flex-1">
                  <button
                    type="button"
                    disabled={!unlocked || current}
                    aria-current={current ? "step" : undefined}
                    onClick={() => onChapter(index)}
                    className={cn(
                      "-mx-1 min-h-8 max-w-full truncate rounded-md px-1 text-left text-sm transition-colors",
                      current ? "font-bold text-ink" : "font-semibold text-ink-muted",
                      unlocked && !current && "hover:text-primary-800",
                      !unlocked && "cursor-default text-ink-subtle",
                    )}
                  >
                    {chapter.label}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
        <SessionModeTag session={session} testId="session-mode-label-setup-desktop" />
        <button
          type="button"
          onClick={onExit}
          className="fw-press min-h-11 shrink-0 rounded-full px-2 text-[15px] font-bold text-primary-800 hover:text-primary-700"
        >
          Save and exit
        </button>
        <UserMenu session={session} />
      </div>
    </header>
  );
}

/**
 * A taste as a picture card (SHL-06): the drawing, the name, and a check in
 * the corner. Selection is the thick primary border plus the filled check.
 */
function TasteCard({
  label,
  subject,
  selected,
  onClick,
}: {
  label: string;
  subject: string;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "fw-press relative flex min-w-0 flex-col overflow-hidden rounded-card bg-surface text-left shadow-e2",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-1 rounded-card ring-inset transition-shadow",
          selected ? "ring-[3px] ring-primary-700" : "ring-1 ring-hairline",
        )}
      />
      <span aria-hidden="true" className="block aspect-[16/10] w-full border-b-2 border-mint-line bg-mint-block p-2">
        <Plate kind="taste" subject={subject} />
      </span>
      <span className="block px-3.5 py-3 text-[15px] font-semibold leading-snug text-ink">{label}</span>
      <span
        aria-hidden="true"
        className={cn(
          "absolute right-2.5 top-2.5 flex size-[26px] items-center justify-center rounded-full",
          selected ? "bg-primary-700 text-white" : "bg-surface ring-[1.5px] ring-inset ring-hairline-strong",
        )}
      >
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </span>
    </button>
  );
}

/** A typical week for an activity level, one dot a day, Monday first. */
function WeekDots({ week }: { week: string }) {
  return (
    <span aria-hidden="true" className="mt-1.5 flex gap-1">
      {[...week].map((day, index) => (
        <span key={index} className={cn("size-2.5 rounded-[3px]", day === "1" ? "bg-primary-500" : "bg-track")} />
      ))}
    </span>
  );
}

/** Share of total calories contributed by each macro (4/4/9 kcal per gram). */
function macroCalorieSplit(macros: MacroTargets) {
  const proteinKcal = macros.protein * 4;
  const carbsKcal = macros.carbs * 4;
  const fatKcal = macros.fat * 9;
  const total = proteinKcal + carbsKcal + fatKcal;
  if (total <= 0) return null;
  return {
    proteinPct: Math.round((proteinKcal / total) * 100),
    carbsPct: Math.round((carbsKcal / total) * 100),
    fatPct: Math.round((fatKcal / total) * 100),
  };
}

const MACRO_TONES = {
  protein: toneStyles[toneFor("protein")],
  carbs: toneStyles[toneFor("carbs")],
  fat: toneStyles[toneFor("fat")],
};

function StepWrapper({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="type-display max-w-2xl text-ink">{title}</h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-normal text-ink-muted md:text-[15px]">
          {subtitle}
        </p>
      </div>
      {children}
    </div>
  );
}

/**
 * A described option as a list-card row: the name and its description stay
 * readable at 320px, where a nowrap chip would clip them. Selection shows as
 * the mint row fill plus a filled check disc, so it never rests on hue alone.
 */
function OptionRow({
  selected,
  onClick,
  title,
  description,
  aside,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  description: React.ReactNode;
  aside?: string;
}) {
  return (
    <ListRowButton
      aria-pressed={selected}
      selected={selected}
      onClick={onClick}
      label={title}
      meta={description}
      // The list card clips overflow, so the focus outline sits inside the row.
      className="fw-press min-h-14 focus-visible:-outline-offset-3!"
      trailing={
        <span className="flex items-center gap-3">
          {aside && <span className="text-sm text-ink-muted">{aside}</span>}
          <span
            aria-hidden="true"
            className={cn(
              "flex size-[22px] items-center justify-center rounded-full transition-colors duration-200 ease-out-soft",
              selected
                ? "bg-primary-700 text-white"
                : "bg-surface ring-[1.5px] ring-inset ring-hairline-strong"
            )}
          >
            {selected && <Check className="size-3" strokeWidth={3} />}
          </span>
        </span>
      }
    />
  );
}

function PlanPreview({ macros }: { macros: ReturnType<typeof getPreviewMacros> }) {
  const split = macros ? macroCalorieSplit(macros) : null;
  const rows = macros && split
    ? [
        { label: "Protein", grams: macros.protein, pct: split.proteinPct, tone: MACRO_TONES.protein },
        { label: "Carbs", grams: macros.carbs, pct: split.carbsPct, tone: MACRO_TONES.carbs },
        { label: "Fat", grams: macros.fat, pct: split.fatPct, tone: MACRO_TONES.fat },
      ]
    : [];

  return (
    <section aria-labelledby="plan-so-far" className="rounded-card border border-hairline bg-surface p-5 shadow-e2">
      <h2 id="plan-so-far" className="type-eyebrow text-primary-700">Your plan so far</h2>
      {macros ? (
        <>
          <div className="mt-4 flex items-center gap-5">
            <Ring value={macros.calories} target={macros.calories} label={`Daily calorie target ${macros.calories.toLocaleString("en-US")} kcal`}>
              <span className="type-figure text-[24px] leading-none text-ink">{macros.calories.toLocaleString("en-US")}</span>
              <span className="mt-1 text-[11px] font-semibold text-ink-muted">kcal a day</span>
            </Ring>
            <dl className="min-w-0 space-y-1.5">
              {rows.map((row) => (
                <div key={row.label} className="flex items-baseline gap-1 text-[15px]">
                  <dt className="sr-only">{row.label}</dt>
                  <dd className="text-ink">
                    <span className="font-bold">{row.grams}g</span> {row.label.toLowerCase()}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mt-5 space-y-3">
            {rows.map((row) => (
              <div key={row.label}>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="font-semibold text-ink">{row.label}</span>
                  <span className="text-ink-muted">{row.pct}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-track">
                  <span
                    className="block h-full rounded-full transition-[width] duration-600 ease-out-soft"
                    style={{ width: `${row.pct}%`, background: row.tone.meter }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13px] leading-snug text-ink-muted">Updates as you answer. Every number stays editable.</p>
        </>
      ) : (
        <div className="mt-4 flex items-center gap-5">
          <Ring value={0} target={1} label="Daily calorie target not set yet">
            <Lock aria-hidden="true" className="size-5 text-ink-muted" strokeWidth={2} />
          </Ring>
          <p className="min-w-0 text-sm leading-normal text-ink-muted">
            Your calories and macros appear once age, body, activity and goal are in.
          </p>
        </div>
      )}
    </section>
  );
}

/** Three macro segments with 2px gaps on the track (README 8.7 split bar). */
function SplitTrack({ split }: { split: NonNullable<ReturnType<typeof macroCalorieSplit>> }) {
  return (
    <div className="relative h-2 overflow-hidden rounded-full bg-track">
      <div className="flex h-full gap-0.5">
        <span
          className="min-w-0.5 rounded-l-full transition-[width] duration-600 ease-out-soft"
          style={{ width: `${split.proteinPct}%`, background: MACRO_TONES.protein.meter }}
        />
        <span
          className="min-w-0.5 transition-[width] duration-600 ease-out-soft"
          style={{ width: `${split.carbsPct}%`, background: MACRO_TONES.carbs.meter }}
        />
        <span
          className="min-w-0.5 rounded-r-full transition-[width] duration-600 ease-out-soft"
          style={{ width: `${split.fatPct}%`, background: MACRO_TONES.fat.meter }}
        />
      </div>
      <QuarterTicks className="bg-surface/70" />
    </div>
  );
}

/**
 * 25 / 50 / 75% rules laid over a share bar. Without them the eye has no scale
 * to judge one segment against another — the bar becomes decoration.
 */
function QuarterTicks({ className }: { className: string }) {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0">
      {[25, 50, 75].map((tick) => (
        <span
          key={tick}
          className={cn("absolute inset-y-0 w-px", className)}
          style={{ left: `${tick}%` }}
        />
      ))}
    </span>
  );
}

/** Share-of-calories bar with a legend, for the fuel card. */
function MacroSplitMeter({
  macros,
  className,
}: {
  macros: MacroTargets;
  className?: string;
}) {
  const split = macroCalorieSplit(macros);
  if (!split) return null;

  const legend = [
    { label: "Protein", pct: split.proteinPct, dot: MACRO_TONES.protein.dot },
    { label: "Carbs", pct: split.carbsPct, dot: MACRO_TONES.carbs.dot },
    { label: "Fat", pct: split.fatPct, dot: MACRO_TONES.fat.dot },
  ];

  return (
    <div className={className}>
      <p className="text-[13px] font-bold text-ink">Share of calories</p>
      <div
        role="img"
        aria-label={`Calorie split: ${split.proteinPct}% protein, ${split.carbsPct}% carbs, ${split.fatPct}% fat.`}
        className="mt-1.5"
      >
        <SplitTrack split={split} />
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
        {legend.map((entry) => (
          <span key={entry.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("size-2 rounded-full", entry.dot)} />
            <span className="text-xs text-ink-muted">
              {entry.label} <span className="font-bold text-ink">{entry.pct}%</span>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

function InsightRow({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <div className="flex gap-3 rounded-inner border border-hairline bg-surface px-4 py-3.5">
      <Icon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
      <div className="min-w-0">
        <p className="text-sm font-bold text-ink">{title}</p>
        <p className="mt-0.5 text-sm leading-normal text-ink-muted">{body}</p>
      </div>
    </div>
  );
}

function MiniMetric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <StatTile
      label={
        <span className="flex items-center gap-1.5">
          <Icon aria-hidden="true" className="size-4 shrink-0 text-primary-700" strokeWidth={2} />
          {label}
        </span>
      }
      value={value}
      className="[&>p:last-child]:text-[19px]"
    />
  );
}

/**
 * The plan as a fuel card (README 9.1): the daily target fills the ring, the
 * gram targets sit beside it, and the calorie share runs underneath.
 */
function FuelCard({
  eyebrow,
  macros,
  className,
}: {
  eyebrow: string;
  macros: MacroTargets;
  className?: string;
}) {
  const grams = [
    { label: "Protein", value: macros.protein, dot: MACRO_TONES.protein.dot },
    { label: "Carbs", value: macros.carbs, dot: MACRO_TONES.carbs.dot },
    { label: "Fat", value: macros.fat, dot: MACRO_TONES.fat.dot },
  ];
  return (
    <div className={cn("rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[22px]", className)}>
      <div className="flex items-center gap-4 md:gap-6">
        <Ring
          value={macros.calories}
          target={macros.calories}
          label={`${eyebrow}: ${macros.calories.toLocaleString("en-US")} kcal per day`}
          className="md:size-33"
        >
          <span className="type-hero-figure text-ink">{macros.calories.toLocaleString("en-US")}</span>
          <span className="mt-1 text-[11px] font-semibold text-ink-muted">kcal/day</span>
        </Ring>
        <div className="min-w-0 flex-1">
          <p className="type-eyebrow text-primary-700">{eyebrow}</p>
          <ul className="mt-2 text-[13px] leading-[1.7] text-ink-muted">
            {grams.map((entry) => (
              <li key={entry.label} className="flex items-center gap-2">
                <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", entry.dot)} />
                <span>
                  <span className="font-bold text-ink">{entry.value}g</span> {entry.label}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <MacroSplitMeter macros={macros} className="mt-4" />
    </div>
  );
}

function SummaryPill({ label, value }: { label: string; value: string }) {
  return (
    <li className={listRowClassName()}>
      <span className="min-w-0 flex-1 text-sm text-ink-muted">{label}</span>
      <span className="shrink-0 text-[15px] font-semibold text-ink">{value}</span>
    </li>
  );
}

function getPreviewMacros(data: OnboardingData) {
  if (!data.gender || !data.heightIn || !data.weightLb || !data.activityLevel || !data.goal || !data.dateOfBirth) {
    return null;
  }
  const age = calculateAge(data.dateOfBirth);
  return calculateMacroTargets({
    gender: data.gender as Gender,
    weightKg: poundsToKg(Number(data.weightLb)),
    heightCm: inchesToCm(Number(data.heightIn)),
    age,
    activityLevel: data.activityLevel as ActivityLevel,
    goal: data.goal as Goal,
    goalAggressiveness: intensityForGoal(data.goal as Goal, data.nutritionAggressiveness),
  });
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function formatActivity(value: ActivityLevel) {
  return ACTIVITY_OPTIONS.find((option) => option.value === value)?.label ?? value.replace("_", " ");
}

function formatDiet(value: string) {
  return DIET_OPTIONS.find((option) => option.value === value)?.label ?? value;
}

function formatOption(options: Array<{ value: string; label: string }>, value: string) {
  return options.find((option) => option.value === value)?.label ?? value.replace(/_/g, " ");
}

function parseCommaList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function inchesToCm(inches: number) {
  return Math.round(inches * 2.54 * 10) / 10;
}

function poundsToKg(pounds: number) {
  return Math.round(pounds * 0.45359237 * 10) / 10;
}

function buildOnboardingPreferences(data: OnboardingData, units: UnitSystem) {
  const diets = data.dietaryPreference === "none" ? [] : [data.dietaryPreference];
  return {
    units,
    diets,
    allergies: normalizeAllergies(data.allergies),
    likes: parseCommaList(data.foodsLove),
    dislikes: parseCommaList(data.foodsAvoid),
    onboarding: {
      heightIn: data.heightIn,
      weightLb: data.weightLb,
      goalTimeline: normalizeGoalTimeline(data.goalTimeline),
      nutritionAggressiveness: data.goal ? intensityForGoal(data.goal, data.nutritionAggressiveness) : data.nutritionAggressiveness,
      dietFlexibility: data.dietFlexibility,
      foodsLove: parseCommaList(data.foodsLove),
      foodsAvoid: parseCommaList(data.foodsAvoid),
      groceryBudget: data.groceryBudget,
      cookingHabits: data.cookingHabits,
      dietTastes: data.dietTastes,
      preferredWorkoutTypes: data.preferredWorkoutTypes,
      favoriteExerciseMethods: data.favoriteExerciseMethods,
      workoutLocation: data.workoutLocation,
      checkInPreference: data.checkInPreference,
      coachStyle: data.coachStyle,
    },
  };
}
