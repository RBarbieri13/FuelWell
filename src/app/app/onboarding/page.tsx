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
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { ListCard, ListRow, ListRowButton, listRowClassName } from "@/components/ui/list-card";
import { Ring } from "@/components/ui/ring";
import { StatTile } from "@/components/ui/stat-tile";
import { toneFor, toneStyles } from "@/lib/design/tones";
import { cn } from "@/lib/utils/cn";
import {
  readPreviewOnboardingOverride,
  writePreviewOnboardingOverride,
} from "@/lib/preview-onboarding";
import {
  PREVIEW_IDENTITY_SCOPE,
  combineHeightParts,
  normalizeAllergies,
  normalizeDisplayName,
  normalizeGoalTimeline,
  onboardingDraftStorageKey,
  splitHeightInches,
  toggleAllergySelection,
  updateProfileAndVerify,
  GoalChangeConfirmationRequiredError,
  type GoalChangeConfirmation,
  type ProfileUpdateClient,
} from "@/lib/profile-preferences";

const LEGACY_STORAGE_KEY = "fuelwell:onboarding:v1";

// The pinned action bar rests on the phone tab bar when the shell draws one
// (58px + its safe-area padding, measured from mobile-nav) and on the screen
// edge when it does not. Sticky offsets are measured inside the shell main's
// bottom padding (--onb-shell-pad, sized for the quick log pill that
// onboarding hides), so the bar subtracts it, and the page pulls it back so
// the bar's resting place and its stuck place are the same.
const PINNED_BAR_VARS =
  "[--onb-bar-bottom:0px] [--onb-bar-safe:env(safe-area-inset-bottom,0px)] [--onb-shell-pad:calc(9rem+env(safe-area-inset-bottom,0px))] max-md:[body:has(.fw-nav-bar)_&]:[--onb-bar-bottom:calc(3.625rem+max(env(safe-area-inset-bottom,0px),0.5rem))] max-md:[body:has(.fw-nav-bar)_&]:[--onb-bar-safe:0px] md:[--onb-bar-safe:0px] md:[--onb-shell-pad:6rem]";
const PINNED_BAR_PULL = "-mb-[calc(var(--onb-shell-pad)-var(--onb-bar-bottom))]";
const PINNED_BAR_OFFSET = "bottom-[calc(var(--onb-bar-bottom)-var(--onb-shell-pad))]";
// Keeps a focused field clear of the pinned bar when focus scrolls it into view.
const FIELD_CLEARANCE = "scroll-mb-[calc(var(--onb-bar-bottom)+8.5rem)]";
const PREVIEW_KIND_STORAGE_KEY = "fuelwell:preview-user-kind";

interface PersistedProgress {
  step: number;
  data: OnboardingData;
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
  { id: "style", title: "Nutrition style", short: "Style", icon: SlidersHorizontal },
  { id: "diet", title: "Food style", short: "Diet", icon: Leaf },
  { id: "tastes", title: "Diet tastes", short: "Tastes", icon: Salad },
  { id: "food", title: "Food habits", short: "Food", icon: ChefHat },
  { id: "allergies", title: "Allergies", short: "Safety", icon: ShieldCheck },
  { id: "workouts", title: "Workouts", short: "Train", icon: Dumbbell },
  { id: "methods", title: "Favorite methods", short: "Methods", icon: Flame },
  { id: "coach", title: "Coach setup", short: "Coach", icon: MessageCircle },
  { id: "plan", title: "Plan preview", short: "Plan", icon: BadgeCheck },
] satisfies { id: string; title: string; short: string; icon: LucideIcon }[];

type StepId = (typeof STEP_META)[number]["id"];

const ACTIVITY_OPTIONS = [
  { value: "sedentary", label: "Sedentary", desc: "Mostly seated days", icon: UserRound },
  { value: "light", label: "Light", desc: "1-3 workouts weekly", icon: Leaf },
  { value: "moderate", label: "Moderate", desc: "3-5 workouts weekly", icon: Activity },
  { value: "active", label: "Active", desc: "Most days include training", icon: Dumbbell },
  { value: "very_active", label: "Very active", desc: "Hard training or active work", icon: Flame },
] satisfies { value: ActivityLevel; label: string; desc: string; icon: LucideIcon }[];

const GOAL_OPTIONS = [
  { value: "lose", label: "Lose weight", desc: "A steady calorie deficit", icon: Scale },
  { value: "maintain", label: "Maintain", desc: "Hold the current lane", icon: Target },
  { value: "gain", label: "Gain weight", desc: "A controlled surplus", icon: Activity },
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
  { value: "fresh_light", label: "Fresh & light", icon: Salad },
  { value: "spicy", label: "Bold & spicy", icon: Flame },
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
  const draftWriteVersion = useRef(0);
  const draftUserIdRef = useRef<string | null>(null);

  const totalSteps = STEP_META.length;
  const progress = ((step + 1) / totalSteps) * 100;
  const currentStep = STEP_META[step];
  const stepId: StepId = currentStep.id;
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
      if (saved && typeof saved.step === "number") {
        const restoredStep = Math.min(Math.max(saved.step, 0), totalSteps - 1);
        setStep(restoredStep);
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
              window.history.replaceState(null, "", "/app/onboarding?preview=new-user");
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

  // Preview progress stays browser-only. Authenticated progress is saved
  // through the user-scoped API and never falls back to localStorage.
  useEffect(() => {
    if (!hydrated.current) return;
    const payload: PersistedProgress = { step, data };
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
  }, [step, data, draftStorageKey, draftMode]);

  const previewMacros = useMemo(() => getPreviewMacros(data), [data]);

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
      const saved = await saveServerDraft({ step, data });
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
        return !!data.nutritionAggressiveness && !!data.dietFlexibility;
      case "workouts":
        return data.preferredWorkoutTypes.length > 0;
      case "coach":
        return !!data.workoutLocation && !!data.checkInPreference && !!data.coachStyle;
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
        return "Enter your height (3 ft or more) and weight (60 lb or more) to continue.";
      case "activity":
        return "Choose your activity level to continue.";
      case "goal":
        return "Pick a goal to continue.";
      case "pace":
        return "Pick a timeline to continue.";
      case "style":
        return "Answer both questions to continue.";
      case "workouts":
        return "Pick at least one workout type to continue.";
      case "coach":
        return "Answer all three questions to continue.";
      default:
        return null;
    }
  }

  async function next() {
    if (step < totalSteps - 1 && canProceed()) {
      const nextStep = step + 1;
      if (documentSaveTarget(draftMode) === "server") {
        const saved = await saveServerDraft({ step: nextStep, data });
        if (!saved) {
          setError("We couldn't save this step. Check your connection and try again.");
          return;
        }
      }
      setError(null);
      setStep(nextStep);
      setMaxStepReached((reached) => Math.max(reached, nextStep));
    }
  }

  function back() {
    if (step > 0) setStep(step - 1);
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
      goalAggressiveness: data.nutritionAggressiveness,
    });
    const preferencesJson = buildOnboardingPreferences(data);

    if (preview) {
      try {
        writePreviewOnboardingOverride({
          completedAt: new Date().toISOString(),
          data,
          macros,
        });
        window.localStorage.setItem(PREVIEW_KIND_STORAGE_KEY, "new-user");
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

  // A checklist item is done only once its step has actually been visited —
  // defaults alone (e.g. dietaryPreference "none") must not pre-check items.
  const stepReached = (id: StepId) =>
    maxStepReached >= STEP_META.findIndex((meta) => meta.id === id);

  const completionItems = [
    { label: "Basics", icon: HeartPulse, done: stepReached("biology") && !!data.dateOfBirth && !!data.gender },
    { label: "Body metrics", icon: Ruler, done: stepReached("body") && !!data.heightIn && !!data.weightLb },
    { label: "Activity", icon: Activity, done: stepReached("activity") && !!data.activityLevel },
    { label: "Goal pace", icon: Clock3, done: stepReached("pace") && !!data.goal && !!data.goalTimeline },
    { label: "Food rules", icon: Leaf, done: stepReached("diet") && !!data.dietaryPreference },
    { label: "Training", icon: Dumbbell, done: stepReached("workouts") && data.preferredWorkoutTypes.length > 0 },
  ];
  const completedCount = completionItems.filter((item) => item.done).length;

  if (draftMode === "failed") {
    return (
      <main className="min-h-full">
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
      </main>
    );
  }

  if (celebration) {
    return (
      <main className="min-h-full">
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
      </main>
    );
  }

  return (
    <main className={cn(PINNED_BAR_VARS, "min-h-full")}>
      {/* One grid so the pinned bar's sticky range is the whole page: on the
          phone it stays put while the question and the plan summary below it
          scroll; on desktop it sits under the question column. */}
      <div
        onFocus={keepFocusedFieldClear}
        className={cn("grid gap-x-10 gap-y-6 px-4 pt-2 md:grid-cols-[minmax(0,1fr)_352px] md:grid-rows-[auto_1fr] md:px-9 md:pt-8", PINNED_BAR_PULL)}
      >
        <div className="min-w-0 md:col-start-1 md:row-start-1">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="type-eyebrow text-primary-700">Setup FuelWell</p>
              <p className="mt-1.5 text-sm leading-normal text-ink-muted">Daily decision setup</p>
            </div>
            <Button variant="secondary" size="sm" onClick={handleSkip} className="shrink-0">
              Skip for now
            </Button>
          </div>

          <div className="mt-5">
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
              <p className="min-w-0 truncate font-bold text-ink">
                Step <span>{step + 1}</span> of <span>{totalSteps}</span>
                <span className="font-normal text-ink-muted"> · {currentStep.title}</span>
              </p>
              <p className="shrink-0 text-ink-muted">{Math.round(progress)}% complete</p>
            </div>
            <StepProgress current={step} total={totalSteps} />
          </div>

          {/* Four states, not three: answered steps carry a check so the
              jump-back targets are distinguishable from steps that are
              merely unlocked but still ahead of the cursor. */}
          <div className="mt-3 hidden flex-wrap gap-1.5 md:flex">
            {STEP_META.map((meta, index) => {
              const isCurrent = index === step;
              const isUnlocked = index <= maxStepReached;
              const isAnswered = isUnlocked && index < step;
              return (
                <button
                  key={meta.short}
                  type="button"
                  onClick={() => setStep(index)}
                  disabled={!isUnlocked}
                  title={meta.title}
                  aria-current={isCurrent ? "step" : undefined}
                  className={cn(
                    "fw-press inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-bold ring-1 ring-inset transition-colors",
                    isCurrent
                      ? "bg-primary-700 text-white ring-primary-700"
                      : isAnswered
                        ? "bg-mint-block text-primary-800 ring-mint-line hover:bg-primary-50"
                        : isUnlocked
                          ? "bg-surface text-primary-800 ring-hairline-strong hover:bg-primary-50"
                          : "cursor-default bg-transparent text-ink-subtle ring-hairline"
                  )}
                >
                  {isAnswered && (
                    <Check aria-hidden="true" className="size-3 shrink-0 text-primary-700" strokeWidth={3} />
                  )}
                  {meta.short}
                </button>
              );
            })}
          </div>

          {isNewUserPreview && (
            <p className="mt-4 flex items-start gap-2.5 rounded-inner border border-hairline bg-surface px-4 py-3 text-sm leading-normal text-ink-muted">
              <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-700" strokeWidth={2} />
              <span className="min-w-0">
                New-user preview mode: complete the intake exactly like a first-time
                user. Answers stay in this browser only and never write to
                production accounts.
              </span>
            </p>
          )}

          {resumed && (
            <p
              role="status"
              className="mt-4 flex items-start gap-2.5 rounded-inner border border-hairline bg-surface px-4 py-3 text-sm leading-normal text-ink-muted"
            >
              <Clock3 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-700" strokeWidth={2} />
              <span className="min-w-0">
                Picked up where you left off. Your progress is saved on this device.
              </span>
            </p>
          )}

          <div className="mt-7">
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
                title="Add body context"
                subtitle="Height and weight set the baseline. Targets stay editable."
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="grid grid-cols-2 gap-3">
                    <Input
                      label="Height (ft)"
                      type="number"
                      min={3}
                      max={8}
                      value={splitHeightInches(data.heightIn).feet}
                      onChange={(event) =>
                        update(
                          "heightIn",
                          combineHeightParts(
                            event.target.value ? Number(event.target.value) : "",
                            splitHeightInches(data.heightIn).inches
                          )
                        )
                      }
                      placeholder="5"
                      className={FIELD_CLEARANCE}
                    />
                    <Input
                      label="Height (in)"
                      type="number"
                      min={0}
                      max={11}
                      value={splitHeightInches(data.heightIn).inches}
                      onChange={(event) =>
                        update(
                          "heightIn",
                          combineHeightParts(
                            splitHeightInches(data.heightIn).feet,
                            event.target.value ? Number(event.target.value) : 0
                          )
                        )
                      }
                      placeholder="11"
                      className={FIELD_CLEARANCE}
                    />
                  </div>
                  <Input
                    label="Weight (lb)"
                    type="number"
                    value={data.weightLb}
                    onChange={(event) => update("weightLb", event.target.value ? Number(event.target.value) : "")}
                    placeholder="180"
                    className={FIELD_CLEARANCE}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <MiniMetric
                    icon={Ruler}
                    label="Height"
                    value={
                      data.heightIn
                        ? `${splitHeightInches(data.heightIn).feet} ft ${splitHeightInches(data.heightIn).inches} in`
                        : "Needed"
                    }
                  />
                  <MiniMetric icon={Scale} label="Weight" value={data.weightLb ? `${data.weightLb} lb` : "Needed"} />
                </div>
              </StepWrapper>
            )}
            {stepId === "activity" && (
              <StepWrapper
                title="How active is a normal week?"
                subtitle="Choose the closest pattern. The coach can refine from logged behavior later."
              >
                <ListCard>
                  {ACTIVITY_OPTIONS.map((option) => (
                    <OptionRow
                      key={option.value}
                      selected={data.activityLevel === option.value}
                      onClick={() => update("activityLevel", option.value)}
                      title={option.label}
                      description={option.desc}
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
                      onClick={() => update("goal", option.value)}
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
                title="How should nutrition feel?"
                subtitle="Pick both the deficit intensity and how much flexibility should be preserved."
              >
                <div className="space-y-5">
                  <div>
                    <p className="type-eyebrow mb-2.5 text-primary-700">Goal aggressiveness</p>
                    <ListCard>
                      {AGGRESSION_OPTIONS.map((option) => (
                        <OptionRow
                          key={option.value}
                          selected={data.nutritionAggressiveness === option.value}
                          onClick={() => update("nutritionAggressiveness", option.value)}
                          title={option.label}
                          description={option.desc}
                        />
                      ))}
                    </ListCard>
                  </div>
                  <div>
                    <p className="type-eyebrow mb-2.5 text-primary-700">Diet flexibility</p>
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
                  </div>
                </div>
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
                title="What do you actually like eating?"
                subtitle="Pick every style that sounds good. Meal and recipe suggestions lead with these."
              >
                <div className="flex flex-wrap gap-2">
                  {DIET_TASTE_OPTIONS.map((option) => (
                    <Chip
                      key={option.value}
                      selected={data.dietTastes.includes(option.value)}
                      onClick={() => toggleListValue("dietTastes", option.value)}
                      className="px-4"
                    >
                      {option.label}
                    </Chip>
                  ))}
                </div>
                <InsightRow
                  icon={Salad}
                  title="Optional but powerful"
                  body="Tastes steer suggestions toward food you want, without restricting what you can log."
                />
              </StepWrapper>
            )}
            {stepId === "food" && (
              <StepWrapper
                title="What foods and habits should FuelWell remember?"
                subtitle="These answers feed the coach and grocery/recipe suggestions without forcing strict meal plans."
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <Input
                    label="Foods you love"
                    type="text"
                    value={data.foodsLove}
                    onChange={(event) => update("foodsLove", event.target.value)}
                    placeholder="Greek yogurt, steak, berries"
                    className={FIELD_CLEARANCE}
                  />
                  <Input
                    label="Foods you avoid or dislike"
                    type="text"
                    value={data.foodsAvoid}
                    onChange={(event) => update("foodsAvoid", event.target.value)}
                    placeholder="Mushrooms, spicy food"
                    className={FIELD_CLEARANCE}
                  />
                </div>
                <div className="grid gap-5 xl:grid-cols-2">
                  <div>
                    <p className="type-eyebrow mb-2.5 text-primary-700">Grocery budget habits</p>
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
                  </div>
                  <div>
                    <p className="type-eyebrow mb-2.5 text-primary-700">Cooking habits</p>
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
                  </div>
                </div>
              </StepWrapper>
            )}
            {stepId === "allergies" && (
              <StepWrapper
                title="Any allergies to flag?"
                subtitle="Select anything the coach should treat as a hard constraint."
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
              </StepWrapper>
            )}
            {stepId === "workouts" && (
              <StepWrapper
                title="What types of workouts do you prefer?"
                subtitle="Choose all that apply. This helps the coach recommend movement you will actually do."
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
            {stepId === "coach" && (
              <StepWrapper
                title="Where and how should the coach check in?"
                subtitle="Workout location, check-in cadence, and coach style stay editable in Settings."
              >
                <div className="space-y-5">
                  <div>
                    <p className="type-eyebrow mb-2.5 text-primary-700">Workout location</p>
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
                  </div>
                  <div>
                    <p className="type-eyebrow mb-2.5 text-primary-700">Check-in preference</p>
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
                  </div>
                  <div>
                    <p className="type-eyebrow mb-2.5 text-primary-700">Coaching style</p>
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
                  </div>
                </div>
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
                      <SummaryPill label="Goal" value={data.goal ? `${data.goal} weight` : "Unset"} />
                      <SummaryPill label="Activity" value={data.activityLevel ? formatActivity(data.activityLevel) : "Unset"} />
                      <SummaryPill label="Style" value={formatOption(AGGRESSION_OPTIONS, data.nutritionAggressiveness)} />
                      <SummaryPill label="Timeline" value={formatOption(TIMELINE_OPTIONS, data.goalTimeline)} />
                      <SummaryPill label="Flexibility" value={formatOption(FLEXIBILITY_OPTIONS, data.dietFlexibility)} />
                      <SummaryPill label="Diet" value={formatDiet(data.dietaryPreference)} />
                      {data.allergies.length > 0 && (
                        <li className={cn(listRowClassName(), "text-sm font-semibold text-ink")}>
                          <ShieldCheck
                            className="size-4 shrink-0 text-accent-700"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          <span className="min-w-0">Allergies flagged: {data.allergies.join(", ")}</span>
                        </li>
                      )}
                    </ListCard>
                  </div>
                ) : (
                  <p className="flex items-start gap-2.5 rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm leading-normal text-accent-700">
                    <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2} />
                    <span className="min-w-0">
                      Missing required info. Go back and complete the highlighted steps.
                    </span>
                  </p>
                )}
                {error && (
                  <p
                    role="alert"
                    className="rounded-inner border border-accent-200 bg-accent-50 px-4 py-3 text-sm leading-normal text-accent-700"
                  >
                    {error}
                  </p>
                )}
              </StepWrapper>
            )}
          </div>
        </div>

        <aside className="min-w-0 space-y-5 md:col-start-2 md:row-span-2 md:row-start-1">
          <div>
            <p className="type-eyebrow text-primary-700">Setup that becomes your daily plan</p>
            <h2 className="type-card-title mt-2 text-ink">
              Build the nutrition system around your real day.
            </h2>
            <p className="mt-1.5 text-sm leading-normal text-ink-muted">
              FuelWell uses these basics to size your targets, shape meal
              suggestions, and keep the coach honest.
            </p>
          </div>

          <div>
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <p className="type-eyebrow text-primary-700">What we have so far</p>
              <p className="text-xs font-semibold text-ink-muted">
                {completedCount}/{completionItems.length} ready
              </p>
            </div>
            <ListCard as="ul">
              {completionItems.map((item) => (
                <ListRow
                  as="li"
                  key={item.label}
                  leading={
                    <span
                      aria-hidden="true"
                      className={cn(
                        "flex size-[22px] shrink-0 items-center justify-center rounded-full transition-colors duration-300 ease-out-soft",
                        item.done
                          ? "bg-primary-700 text-white"
                          : "bg-surface text-ink-subtle ring-[1.5px] ring-inset ring-hairline-strong"
                      )}
                    >
                      {item.done ? (
                        <Check className="size-3" strokeWidth={3} />
                      ) : (
                        <item.icon className="size-3" strokeWidth={2.4} />
                      )}
                    </span>
                  }
                  label={
                    <span className={cn("text-sm", item.done ? "text-ink" : "font-medium text-ink-muted")}>
                      {item.label}
                    </span>
                  }
                  className="py-2.5"
                />
              ))}
            </ListCard>
          </div>

          <PlanPreview macros={previewMacros} data={data} />
        </aside>

        <div
          data-pinned-bar
          className={cn(
            PINNED_BAR_OFFSET,
            "sticky z-51 -mx-4 border-t border-hairline bg-page px-4 pt-3 pb-[calc(0.75rem+var(--onb-bar-safe))] md:z-10 md:col-start-1 md:row-start-2 md:mx-0 md:self-start md:px-0",
            // A z above the tab bar also clears the dialog scrim and the user
            // menu panel, so the bar steps aside while either is open.
            "max-md:[body:has([role=menu])_&]:invisible",
            goalConfirmation !== null && "max-md:invisible"
          )}
        >
          {proceedHint() && (
            <p aria-live="polite" className="mb-2.5 text-[13px] leading-snug text-ink-muted md:text-right">
              {proceedHint()}
            </p>
          )}
          <div className="flex items-center gap-2">
            {step > 0 && (
              <Button variant="secondary" size="lg" onClick={back} className="shrink-0">
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
            )}

            {step < totalSteps - 1 ? (
              <Button onClick={next} disabled={!canProceed()} size="lg" className="flex-1 md:ml-auto md:min-w-44 md:flex-none">
                {step === 0 ? "Start setup" : "Next"}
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

      <Dialog
        open={goalConfirmation !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setGoalConfirmation(null);
        }}
      >
        <DialogContent aria-label="Confirm target change" className="sm:max-w-lg">
          <DialogHeader className="pr-12">
            <DialogTitle>Confirm target change</DialogTitle>
            <DialogDescription>
              Finishing setup with these answers makes a large change to your daily targets.
              Nothing is saved until you confirm.
            </DialogDescription>
          </DialogHeader>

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
            <p role="status" className="text-sm leading-normal text-ink-muted">
              That confirmation is no longer valid. Review the change again.
            </p>
          )}

          <DialogFooter>
            <Button
              onClick={() => goalConfirmation && handleComplete(goalConfirmation)}
              loading={saving}
            >
              Confirm change
            </Button>
            <Button variant="secondary" onClick={() => setGoalConfirmation(null)} disabled={saving}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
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
          targets, food preferences, and enough context for the coach to make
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
 * The 9px setup meter (README 8.7). Steps are counted, not timed, so the fill
 * is the share of steps reached and the value text names the step.
 */
function StepProgress({
  current,
  total,
  className,
}: {
  current: number;
  total: number;
  className?: string;
}) {
  return (
    <div
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={current + 1}
      aria-valuetext={`Step ${current + 1} of ${total}`}
      className={cn("h-[9px] overflow-hidden rounded-full bg-track", className)}
    >
      <span
        aria-hidden="true"
        className="block h-full rounded-full bg-primary-500 transition-[width] duration-600 ease-out-soft"
        style={{ width: `${((current + 1) / total) * 100}%` }}
      />
    </div>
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
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  description: string;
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
      }
    />
  );
}

function PlanPreview({
  macros,
  data,
}: {
  macros: ReturnType<typeof getPreviewMacros>;
  data: OnboardingData;
}) {
  return (
    <div className="rounded-card border border-hairline bg-surface p-4 shadow-e2 md:p-[18px]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="type-eyebrow text-primary-700">Live preview</p>
          <h2 className="type-card-title mt-2 text-ink">
            {macros ? (
              <>
                <span>{macros.calories}</span> kcal plan
              </>
            ) : (
              "Plan unlocks soon"
            )}
          </h2>
        </div>
        {macros ? (
          <BadgeCheck aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
        ) : (
          <Lock aria-hidden="true" className="size-5 shrink-0 text-ink-muted" strokeWidth={2} />
        )}
      </div>

      {macros ? (
        <div className="mt-4 space-y-3">
          <PreviewSplitBar macros={macros} />
          <div className="divide-y divide-hairline-soft">
            <PreviewRow label="Protein" value={`${macros.protein}g`} dot={MACRO_TONES.protein.dot} />
            <PreviewRow label="Carbs" value={`${macros.carbs}g`} dot={MACRO_TONES.carbs.dot} />
            <PreviewRow label="Fat" value={`${macros.fat}g`} dot={MACRO_TONES.fat.dot} />
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm leading-normal text-ink-muted">
          Complete age, body context, activity, and goal to see the starting
          targets before saving.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-1.5">
        <SummaryChip
          label={data.goal ? formatOption(GOAL_OPTIONS, data.goal) : "Goal pending"}
          pending={!data.goal}
        />
        <SummaryChip
          label={data.activityLevel ? formatActivity(data.activityLevel) : "Activity pending"}
          pending={!data.activityLevel}
        />
        <SummaryChip label={formatOption(AGGRESSION_OPTIONS, data.nutritionAggressiveness)} />
        <SummaryChip label={formatOption(CHECK_IN_OPTIONS, data.checkInPreference)} />
      </div>
    </div>
  );
}

function PreviewRow({ label, value, dot }: { label: string; value: string; dot: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", dot)} />
        <span className="truncate text-sm font-semibold text-ink">{label}</span>
      </div>
      <span className="shrink-0 text-sm font-bold text-ink">{value}</span>
    </div>
  );
}

/**
 * Share-of-calories bar for the live preview. Every segment comes from the
 * calculated macro targets (4/4/9 kcal per gram) — nothing here is decorative.
 */
function PreviewSplitBar({ macros }: { macros: MacroTargets }) {
  const split = macroCalorieSplit(macros);
  if (!split) return null;

  return (
    <div
      role="img"
      aria-label={`Calorie split: ${split.proteinPct}% protein, ${split.carbsPct}% carbs, ${split.fatPct}% fat.`}
    >
      <SplitTrack split={split} />
      <p className="mt-2 text-xs text-ink-muted">
        {split.proteinPct}% protein · {split.carbsPct}% carbs · {split.fatPct}% fat
      </p>
    </div>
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

function SummaryChip({ label, pending = false }: { label: string; pending?: boolean }) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-1 text-xs font-bold",
        pending
          ? "border border-dashed border-hairline-strong text-ink-muted"
          : "bg-page text-ink-muted"
      )}
    >
      {label}
    </span>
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
          label={`${eyebrow}: ${macros.calories} kcal per day`}
          className="md:size-33"
        >
          <span className="type-hero-figure text-ink">{macros.calories}</span>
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
      <span className="shrink-0 text-[15px] font-semibold capitalize text-ink">{value}</span>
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
    goalAggressiveness: data.nutritionAggressiveness,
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

function buildOnboardingPreferences(data: OnboardingData) {
  const diets = data.dietaryPreference === "none" ? [] : [data.dietaryPreference];
  return {
    units: "imperial",
    diets,
    allergies: normalizeAllergies(data.allergies),
    likes: parseCommaList(data.foodsLove),
    dislikes: parseCommaList(data.foodsAvoid),
    onboarding: {
      heightIn: data.heightIn,
      weightLb: data.weightLb,
      goalTimeline: normalizeGoalTimeline(data.goalTimeline),
      nutritionAggressiveness: data.nutritionAggressiveness,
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
