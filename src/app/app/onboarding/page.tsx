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
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  Utensils,
  WheatOff,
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
import { Input } from "@/components/ui/input";
import { Logo } from "@/components/ui/logo";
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
  const CurrentStepIcon = currentStep.icon;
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
      <main className="fw-app-surface min-h-full">
        <div className="fw-page-inner flex min-h-full max-w-3xl flex-col items-stretch justify-center gap-5 py-10">
          <section
            role="alert"
            className="rounded-[2rem] border border-hairline bg-surface/95 p-6 text-center shadow-e4 md:p-10"
          >
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-red-600 ring-1 ring-inset ring-red-200">
              <ShieldAlert className="h-8 w-8" strokeWidth={2} aria-hidden="true" />
            </span>
            <h1 className="fw-heading mt-5 text-2xl md:text-4xl">Your setup progress did not load</h1>
            <p className="mx-auto mt-3 max-w-md text-base font-semibold leading-7 text-ink-muted">
              {error ?? "Unable to load onboarding progress."} Setup is paused so nothing saved to
              your account is overwritten.
            </p>
            <Button size="lg" className="mt-8 w-full sm:w-auto" onClick={() => setDraftLoadAttempt((attempt) => attempt + 1)}>
              Try again
            </Button>
          </section>
        </div>
      </main>
    );
  }

  if (celebration) {
    return (
      <main className="fw-app-surface min-h-full">
        <div className="fw-page-inner flex min-h-full max-w-3xl flex-col items-stretch justify-center gap-5 py-10">
          {/* The payoff screen. Content lands in sequence — seal, headline,
              target, macros — so it reads as a reveal rather than a form that
              happened to change. All delays are transitions/animations, which
              the global prefers-reduced-motion rule collapses to ~0ms. */}
          <section className="animate-in fade-in slide-in-from-bottom-3 relative overflow-hidden rounded-[2rem] border border-hairline bg-surface/95 p-6 text-center shadow-e4 duration-500 ease-out-soft md:p-10">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 h-56 w-[28rem] max-w-[140%] -translate-x-1/2 rounded-full bg-primary-100/55 blur-3xl"
            />
            <div className="relative">
              <span className="relative mx-auto flex h-24 w-24 items-center justify-center">
                <span
                  aria-hidden="true"
                  className="animate-in zoom-in absolute inset-0 rounded-full bg-primary-100/60 duration-700 ease-out-soft"
                />
                <span
                  aria-hidden="true"
                  className="animate-in zoom-in absolute inset-2 rounded-full ring-1 ring-inset ring-primary-200 delay-100 duration-700 ease-out-soft"
                />
                <span className="animate-in zoom-in relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-b from-primary-500 to-teal-600 text-white shadow-glow duration-700 ease-spring">
                  <Check className="h-8 w-8" strokeWidth={2.5} />
                </span>
              </span>
              <p className="animate-in fade-in mt-5 text-[0.6875rem] font-black uppercase tracking-[0.18em] text-primary-700 delay-150 duration-500 fill-mode-both">
                Setup complete
              </p>
              <h1 className="fw-heading animate-in fade-in slide-in-from-bottom-2 mt-1.5 text-2xl delay-200 duration-500 ease-out-soft fill-mode-both md:text-4xl">
                {data.displayName ? `You're set, ${data.displayName}.` : "You're all set."}
              </h1>
              <p className="animate-in fade-in mx-auto mt-3 max-w-md text-base font-semibold leading-7 text-ink-muted delay-300 duration-500 fill-mode-both">
                Your plan is live. The dashboard, coach, and meal suggestions now
                use these targets.
              </p>
              <div className="fw-mint-panel animate-in fade-in slide-in-from-bottom-2 mt-6 rounded-[1.75rem] border p-5 delay-300 duration-500 ease-out-soft fill-mode-both">
                <p className="text-sm font-black uppercase tracking-[0.16em] text-primary-700">
                  Daily calorie target
                </p>
                <div className="mt-2 flex flex-wrap items-end justify-center gap-x-2 gap-y-1">
                  <p className="text-5xl font-black leading-none tabular-nums text-ink">
                    {celebration.macros.calories}
                  </p>
                  <p className="pb-1 text-sm font-black uppercase tracking-[0.1em] text-primary-700">
                    kcal/day
                  </p>
                </div>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ["protein", "Protein", celebration.macros.protein],
                    ["carbs", "Carbs", celebration.macros.carbs],
                    ["fat", "Fat", celebration.macros.fat],
                  ] as const
                ).map(([color, label, value], index) => (
                  <MacroTile
                    key={label}
                    color={color}
                    label={label}
                    value={value}
                    className="animate-in fade-in slide-in-from-bottom-2 duration-500 ease-out-soft fill-mode-both"
                    style={{ animationDelay: `${380 + index * 90}ms` }}
                  />
                ))}
              </div>
              <MacroSplitMeter
                className="animate-in fade-in mt-4 delay-700 duration-500 fill-mode-both"
                macros={celebration.macros}
              />
              <Button
                size="lg"
                className="mt-8 w-full sm:w-auto"
                onClick={() => router.push("/app/dashboard?setup=complete")}
              >
                Open your dashboard
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </section>
        </div>
      </main>
    );
  }

  return (
    <main className="fw-app-surface min-h-full">
      <div className="fw-page-inner flex min-h-full max-w-7xl flex-col gap-5">
        <header className="flex items-center justify-between gap-4">
          <div>
            <div className="hidden md:block">
              <Logo href="/app/dashboard" size="lg" />
            </div>
            <h1 className="fw-heading text-2xl md:hidden">Setup FuelWell</h1>
            <p className="mt-1 text-sm font-semibold text-ink-muted">
              Daily decision setup
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleSkip}
            className="shrink-0 rounded-full px-4"
          >
            Skip for now
          </Button>
        </header>

        {isNewUserPreview && (
          <div className="flex gap-3 rounded-[1.5rem] border border-hairline bg-surface/85 px-4 py-3 shadow-e1">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[0.8rem] bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100">
              <ShieldCheck className="h-4 w-4" strokeWidth={2} />
            </span>
            <p className="min-w-0 text-sm font-semibold leading-6 text-ink-muted">
              New-user preview mode: complete the intake exactly like a first-time
              user. Answers stay in this browser only and never write to
              production accounts.
            </p>
          </div>
        )}

        <section className="grid flex-1 gap-4 lg:grid-cols-[0.72fr_1fr] lg:gap-5">
          <aside className="fw-dark-panel order-2 flex flex-col justify-between rounded-[2rem] border p-6 lg:order-1 lg:p-8">
            <div className="space-y-8">
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-black uppercase tracking-[0.18em] text-primary-100">
                <Sparkles className="h-4 w-4" />
                Setup that becomes your daily plan
              </div>

              <div>
                <h1 className="max-w-xl text-4xl font-black leading-[1.03] tracking-tight text-white md:text-5xl">
                  Build the nutrition system around your real day.
                </h1>
                <p className="mt-4 max-w-lg text-base font-semibold leading-7 text-white/70">
                  FuelWell uses these basics to size your targets, shape meal
                  suggestions, and keep the coach honest.
                </p>
              </div>

              <div>
                <div className="mb-3 flex items-baseline justify-between gap-3">
                  <p className="text-[0.6875rem] font-black uppercase tracking-[0.16em] text-primary-100/80">
                    What we have so far
                  </p>
                  <p className="text-xs font-black tabular-nums text-white/70">
                    {completedCount}/{completionItems.length} ready
                  </p>
                </div>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                  {completionItems.map((item) => (
                    <div
                      key={item.label}
                      className={cn(
                        "flex min-h-14 items-center gap-3 rounded-[1.25rem] p-3 ring-1 ring-inset transition-colors duration-300 ease-out-soft",
                        item.done
                          ? "bg-white/[0.12] ring-primary-300/40"
                          : "bg-white/[0.05] ring-white/10"
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-300 ease-out-soft",
                          item.done ? "bg-primary-300 text-primary-950" : "bg-white/10 text-white/50"
                        )}
                      >
                        {item.done ? (
                          <Check className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.5} />
                        ) : (
                          <item.icon className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} />
                        )}
                      </span>
                      <span
                        className={cn(
                          "min-w-0 text-sm font-black",
                          item.done ? "text-white" : "text-white/60"
                        )}
                      >
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <PlanPreview macros={previewMacros} data={data} />
          </aside>

          <section className="order-1 flex flex-col rounded-[2rem] border border-hairline bg-surface/90 shadow-e4 backdrop-blur lg:order-2">
            <div className="border-b border-hairline p-4 md:p-7">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="flex min-w-0 items-center gap-4">
                  <div className="fw-icon-chip shrink-0 ring-1 ring-inset ring-primary-200/70">
                    <CurrentStepIcon className="h-[1.375rem] w-[1.375rem]" strokeWidth={2} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-black uppercase tracking-[0.18em] text-primary-700">
                      Step <span className="tabular-nums">{step + 1}</span> of{" "}
                      <span className="tabular-nums">{totalSteps}</span>
                    </p>
                    <h2 className="fw-heading text-2xl md:text-3xl">{currentStep.title}</h2>
                  </div>
                </div>
                <p className="shrink-0 text-sm font-black tabular-nums text-ink-muted md:text-right">
                  {Math.round(progress)}% complete
                </p>
              </div>

              <StepProgress current={step} total={totalSteps} className="mt-4 md:mt-5" />

              {/* Four states, not three: answered steps carry a check so the
                  jump-back targets are distinguishable from steps that are
                  merely unlocked but still ahead of the cursor. */}
              <div className="mt-4 hidden flex-wrap gap-1.5 md:flex">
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
                        "fw-press inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-black ring-1 ring-inset",
                        isCurrent
                          ? "bg-primary-600 text-white ring-primary-700 shadow-e1"
                          : isAnswered
                            ? "bg-primary-50 text-primary-800 ring-primary-200 hover:bg-primary-100"
                            : isUnlocked
                              ? "bg-surface text-ink-muted ring-hairline-strong hover:bg-primary-50 hover:text-primary-800 hover:ring-primary-200"
                              : "cursor-default bg-surface-muted text-ink-faint ring-hairline"
                      )}
                    >
                      {isAnswered && (
                        <Check
                          aria-hidden="true"
                          className="h-3 w-3 shrink-0 text-primary-600"
                          strokeWidth={3}
                        />
                      )}
                      {meta.short}
                    </button>
                  );
                })}
              </div>

              {resumed && (
                <p
                  role="status"
                  className="mt-4 flex items-start gap-2.5 rounded-2xl bg-primary-50 px-4 py-3 text-sm font-bold leading-6 text-primary-800 ring-1 ring-inset ring-primary-100"
                >
                  <Clock3
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary-600"
                    strokeWidth={2}
                  />
                  <span className="min-w-0">
                    Picked up where you left off. Your progress is saved on this device.
                  </span>
                </p>
              )}
            </div>

            <div className="flex-1 p-4 md:p-8">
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
                    className="h-14 text-base"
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
                  <div className="grid gap-3 sm:grid-cols-3">
                    {(["male", "female", "other"] as Gender[]).map((gender) => (
                      <OptionTile
                        key={gender}
                        selected={data.gender === gender}
                        onClick={() => update("gender", gender)}
                        icon={gender === "male" ? Activity : gender === "female" ? HeartPulse : Sparkles}
                        title={capitalize(gender)}
                      />
                    ))}
                  </div>
                </StepWrapper>
              )}
              {stepId === "body" && (
                <StepWrapper
                  title="Add body context"
                  subtitle="Height and weight set the baseline. Targets stay editable."
                >
                  <div className="grid gap-4 sm:grid-cols-2">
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
                        className="h-14 text-base"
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
                        className="h-14 text-base"
                      />
                    </div>
                    <Input
                      label="Weight (lb)"
                      type="number"
                      value={data.weightLb}
                      onChange={(event) => update("weightLb", event.target.value ? Number(event.target.value) : "")}
                      placeholder="180"
                      className="h-14 text-base"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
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
                  <div className="grid gap-3">
                    {ACTIVITY_OPTIONS.map((option) => (
                      <OptionTile
                        key={option.value}
                        selected={data.activityLevel === option.value}
                        onClick={() => update("activityLevel", option.value)}
                        icon={option.icon}
                        title={option.label}
                        description={option.desc}
                      />
                    ))}
                  </div>
                </StepWrapper>
              )}
              {stepId === "goal" && (
                <StepWrapper
                  title="What is the main direction?"
                  subtitle="This changes the calorie target, not your ability to make flexible choices."
                >
                  <div className="grid gap-3 md:grid-cols-3">
                    {GOAL_OPTIONS.map((option) => (
                      <OptionTile
                        key={option.value}
                        selected={data.goal === option.value}
                        onClick={() => update("goal", option.value)}
                        icon={option.icon}
                        title={option.label}
                        description={option.desc}
                      />
                    ))}
                  </div>
                </StepWrapper>
              )}
              {stepId === "pace" && (
                <StepWrapper
                  title="How quickly would you like to reach it?"
                  subtitle="This sets the pace. The coach should always make clear that you can change it later."
                >
                  <div className="grid gap-3 md:grid-cols-3">
                    {TIMELINE_OPTIONS.map((option) => (
                      <OptionTile
                        key={option.value}
                        selected={data.goalTimeline === option.value}
                        onClick={() => update("goalTimeline", option.value)}
                        icon={option.icon}
                        title={option.label}
                        description={option.desc}
                      />
                    ))}
                  </div>
                </StepWrapper>
              )}
              {stepId === "style" && (
                <StepWrapper
                  title="How should nutrition feel?"
                  subtitle="Pick both the deficit intensity and how much flexibility should be preserved."
                >
                  <div className="space-y-5">
                    <div>
                      <p className="mb-3 text-[0.6875rem] font-black uppercase tracking-[0.16em] text-ink-muted">
                        Goal aggressiveness
                      </p>
                      <div className="grid gap-3 md:grid-cols-2">
                        {AGGRESSION_OPTIONS.map((option) => (
                          <OptionTile
                            key={option.value}
                            selected={data.nutritionAggressiveness === option.value}
                            onClick={() => update("nutritionAggressiveness", option.value)}
                            icon={option.icon}
                            title={option.label}
                            description={option.desc}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-3 text-[0.6875rem] font-black uppercase tracking-[0.16em] text-ink-muted">
                        Diet flexibility
                      </p>
                      <div className="grid gap-3 md:grid-cols-2">
                        {FLEXIBILITY_OPTIONS.map((option) => (
                          <OptionTile
                            key={option.value}
                            selected={data.dietFlexibility === option.value}
                            onClick={() => update("dietFlexibility", option.value)}
                            icon={option.icon}
                            title={option.label}
                            description={option.desc}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </StepWrapper>
              )}
              {stepId === "diet" && (
                <StepWrapper
                  title="Any food style to respect?"
                  subtitle="This tunes recipes and coach suggestions without hiding manual logging."
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    {DIET_OPTIONS.map((option) => (
                      <OptionTile
                        key={option.value}
                        selected={data.dietaryPreference === option.value}
                        onClick={() => update("dietaryPreference", option.value)}
                        icon={option.icon}
                        title={option.label}
                      />
                    ))}
                  </div>
                </StepWrapper>
              )}
              {stepId === "tastes" && (
                <StepWrapper
                  title="What do you actually like eating?"
                  subtitle="Pick every style that sounds good. Meal and recipe suggestions lead with these."
                >
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {DIET_TASTE_OPTIONS.map((option) => (
                      <OptionTile
                        key={option.value}
                        selected={data.dietTastes.includes(option.value)}
                        onClick={() => toggleListValue("dietTastes", option.value)}
                        icon={option.icon}
                        title={option.label}
                      />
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
                  <div className="grid gap-4 md:grid-cols-2">
                    <Input
                      label="Foods you love"
                      type="text"
                      value={data.foodsLove}
                      onChange={(event) => update("foodsLove", event.target.value)}
                      placeholder="Greek yogurt, steak, berries"
                      className="h-14 text-base"
                    />
                    <Input
                      label="Foods you avoid or dislike"
                      type="text"
                      value={data.foodsAvoid}
                      onChange={(event) => update("foodsAvoid", event.target.value)}
                      placeholder="Mushrooms, spicy food"
                      className="h-14 text-base"
                    />
                  </div>
                  <div className="grid gap-5 xl:grid-cols-2">
                    <div>
                      <p className="mb-3 text-[0.6875rem] font-black uppercase tracking-[0.16em] text-ink-muted">
                        Grocery budget habits
                      </p>
                      <div className="grid gap-3">
                        {GROCERY_BUDGET_OPTIONS.map((option) => (
                          <OptionTile
                            key={option.value}
                            selected={data.groceryBudget === option.value}
                            onClick={() => update("groceryBudget", option.value)}
                            icon={option.icon}
                            title={option.label}
                            description={option.desc}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-3 text-[0.6875rem] font-black uppercase tracking-[0.16em] text-ink-muted">
                        Cooking habits
                      </p>
                      <div className="grid gap-3">
                        {COOKING_OPTIONS.map((option) => (
                          <OptionTile
                            key={option.value}
                            selected={data.cookingHabits === option.value}
                            onClick={() => update("cookingHabits", option.value)}
                            icon={option.icon}
                            title={option.label}
                            description={option.desc}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </StepWrapper>
              )}
              {stepId === "allergies" && (
                <StepWrapper
                  title="Any allergies to flag?"
                  subtitle="Select anything the coach should treat as a hard constraint."
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    {ALLERGY_OPTIONS.map((allergy) => (
                      <OptionTile
                        key={allergy}
                        selected={allergy === "None" ? data.allergies.length === 0 : data.allergies.includes(allergy)}
                        onClick={() => toggleAllergy(allergy)}
                        icon={allergy === "None" ? Check : WheatOff}
                        title={allergy}
                        tone="accent"
                      />
                    ))}
                  </div>
                </StepWrapper>
              )}
              {stepId === "workouts" && (
                <StepWrapper
                  title="What types of workouts do you prefer?"
                  subtitle="Choose all that apply. This helps the coach recommend movement you will actually do."
                >
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {WORKOUT_TYPE_OPTIONS.map((option) => (
                      <OptionTile
                        key={option.value}
                        selected={data.preferredWorkoutTypes.includes(option.value)}
                        onClick={() => toggleWorkoutType(option.value)}
                        icon={option.icon}
                        title={option.label}
                      />
                    ))}
                  </div>
                </StepWrapper>
              )}
              {stepId === "methods" && (
                <StepWrapper
                  title="Which ways of moving do you enjoy most?"
                  subtitle="Pick your favorites. Workout recommendations start from movement you already like."
                >
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {EXERCISE_METHOD_OPTIONS.map((option) => (
                      <OptionTile
                        key={option.value}
                        selected={data.favoriteExerciseMethods.includes(option.value)}
                        onClick={() => toggleListValue("favoriteExerciseMethods", option.value)}
                        icon={option.icon}
                        title={option.label}
                      />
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
                      <p className="mb-3 text-[0.6875rem] font-black uppercase tracking-[0.16em] text-ink-muted">
                        Workout location
                      </p>
                      <div className="grid gap-3 md:grid-cols-2">
                        {WORKOUT_LOCATION_OPTIONS.map((option) => (
                          <OptionTile
                            key={option.value}
                            selected={data.workoutLocation === option.value}
                            onClick={() => update("workoutLocation", option.value)}
                            icon={option.icon}
                            title={option.label}
                            description={option.desc}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-3 text-[0.6875rem] font-black uppercase tracking-[0.16em] text-ink-muted">
                        Check-in preference
                      </p>
                      <div className="grid gap-3 md:grid-cols-3">
                        {CHECK_IN_OPTIONS.map((option) => (
                          <OptionTile
                            key={option.value}
                            selected={data.checkInPreference === option.value}
                            onClick={() => update("checkInPreference", option.value)}
                            icon={option.icon}
                            title={option.label}
                            description={option.desc}
                          />
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-3 text-[0.6875rem] font-black uppercase tracking-[0.16em] text-ink-muted">
                        Coaching style
                      </p>
                      <div className="grid gap-3 md:grid-cols-3">
                        {COACH_STYLE_OPTIONS.map((option) => (
                          <OptionTile
                            key={option.value}
                            selected={data.coachStyle === option.value}
                            onClick={() => update("coachStyle", option.value)}
                            icon={option.icon}
                            title={option.label}
                            description={option.desc}
                          />
                        ))}
                      </div>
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
                    <div className="space-y-5">
                      <div className="fw-mint-panel rounded-[1.75rem] border p-5">
                        <p className="text-sm font-black uppercase tracking-[0.16em] text-primary-700">
                          Starting calorie target
                        </p>
                        <div className="mt-3 flex flex-wrap items-end gap-x-3 gap-y-1">
                          <p className="text-5xl font-black leading-none tabular-nums text-ink">
                            {previewMacros.calories}
                          </p>
                          <p className="text-base font-black text-ink-muted">kcal/day</p>
                        </div>
                      </div>
                      <div className="grid gap-3 md:grid-cols-3">
                        <MacroTile color="protein" label="Protein" value={previewMacros.protein} />
                        <MacroTile color="carbs" label="Carbs" value={previewMacros.carbs} />
                        <MacroTile color="fat" label="Fat" value={previewMacros.fat} />
                      </div>
                      <MacroSplitMeter macros={previewMacros} />
                      <div className="grid gap-3 md:grid-cols-3">
                        <SummaryPill label="Goal" value={data.goal ? `${data.goal} weight` : "Unset"} />
                        <SummaryPill label="Activity" value={data.activityLevel ? formatActivity(data.activityLevel) : "Unset"} />
                        <SummaryPill label="Style" value={formatOption(AGGRESSION_OPTIONS, data.nutritionAggressiveness)} />
                      </div>
                      <div className="grid gap-3 md:grid-cols-3">
                        <SummaryPill label="Timeline" value={formatOption(TIMELINE_OPTIONS, data.goalTimeline)} />
                        <SummaryPill label="Flexibility" value={formatOption(FLEXIBILITY_OPTIONS, data.dietFlexibility)} />
                        <SummaryPill label="Diet" value={formatDiet(data.dietaryPreference)} />
                      </div>
                      {data.allergies.length > 0 && (
                        <div className="fw-soft-row flex flex-wrap items-center gap-x-2 gap-y-1 p-4 text-sm font-bold text-ink-muted">
                          <ShieldCheck
                            className="h-4 w-4 shrink-0 text-accent-600"
                            strokeWidth={2}
                            aria-hidden="true"
                          />
                          Allergies flagged: {data.allergies.join(", ")}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex gap-3 rounded-[1.25rem] bg-accent-50 px-4 py-3 ring-1 ring-inset ring-accent-100">
                      <Lock
                        className="mt-0.5 h-4 w-4 shrink-0 text-accent-600"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <p className="min-w-0 text-sm font-bold leading-6 text-accent-700">
                        Missing required info. Go back and complete the highlighted steps.
                      </p>
                    </div>
                  )}
                  {error && (
                    <p
                      role="alert"
                      className="mt-4 flex gap-3 rounded-[1.25rem] bg-red-50 px-4 py-3 ring-1 ring-inset ring-red-200"
                    >
                      <ShieldAlert
                        aria-hidden="true"
                        className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                        strokeWidth={2}
                      />
                      <span className="min-w-0 text-sm font-bold leading-6 text-red-700">
                        {error}
                      </span>
                    </p>
                  )}
                </StepWrapper>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline p-4 md:p-7">
              {step > 0 ? (
                <Button variant="ghost" onClick={back}>
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
              ) : (
                <div />
              )}

              {proceedHint() && (
                <p
                  aria-live="polite"
                  className="order-last w-full text-center text-sm font-semibold text-ink-muted md:order-none md:w-auto md:text-right"
                >
                  {proceedHint()}
                </p>
              )}

              {step < totalSteps - 1 ? (
                <Button onClick={next} disabled={!canProceed()} size="lg">
                  {step === 0 ? "Start setup" : "Next"}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={() => handleComplete()} loading={saving} size="lg">
                  {isNewUserPreview ? "Complete preview setup" : "Complete setup"}
                </Button>
              )}
            </div>
          </section>
        </section>
      </div>

      <Dialog
        open={goalConfirmation !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setGoalConfirmation(null);
        }}
      >
        <DialogContent
          aria-label="Confirm target change"
          className="rounded-[1.75rem] bg-surface p-0 text-ink shadow-e4 ring-1 ring-inset ring-hairline sm:max-w-lg"
        >
          <div className="p-5 md:p-6">
            <DialogHeader className="gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[1rem] bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100">
                  <Target className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} />
                </span>
                <div className="min-w-0">
                  <DialogTitle className="text-lg font-black text-ink">
                    Confirm target change
                  </DialogTitle>
                  <DialogDescription className="mt-1 text-sm font-semibold leading-6 text-ink-muted">
                    Finishing setup with these answers makes a large change to your daily targets.
                    Nothing is saved until you confirm.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            <ul className="mt-5 divide-y divide-hairline rounded-[1.15rem] bg-surface-muted ring-1 ring-inset ring-hairline">
              {(goalConfirmation?.changes ?? []).map((change) => {
                const [label, value] = change.split(": ");
                return (
                  <li key={change} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3">
                    <span className="text-sm font-bold text-ink-muted">{label}</span>
                    <span className="text-sm font-black tabular-nums text-ink">{value}</span>
                  </li>
                );
              })}
            </ul>
            {goalConfirmationRenewed && (
              <p role="status" className="mt-4 text-sm font-semibold leading-6 text-ink-muted">
                That confirmation is no longer valid. Review the change again.
              </p>
            )}
          </div>

          {/* The shared footer bleeds past padded content; this dialog has none. */}
          <DialogFooter className="mx-0 mb-0 rounded-b-[1.75rem] border-hairline bg-surface-muted/80">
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
    "h-14 w-full min-w-0 rounded-[1rem] border border-hairline-strong bg-surface px-3 text-base font-bold text-ink outline-none transition duration-200 ease-out-soft hover:border-primary-200 focus:border-primary-400 focus:ring-2 focus:ring-primary-100";

  // "September" clips inside a third-width select on a 320px screen, so the
  // month claims the full row until there is width for the three-up layout.
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1.4fr_0.8fr_1fr]">
      <label className="col-span-2 block sm:col-span-1">
        <span className="mb-1.5 block text-[0.6875rem] font-black uppercase tracking-[0.14em] text-ink-muted">Month</span>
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
        <span className="mb-1.5 block text-[0.6875rem] font-black uppercase tracking-[0.14em] text-ink-muted">Day</span>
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
        <span className="mb-1.5 block text-[0.6875rem] font-black uppercase tracking-[0.14em] text-ink-muted">Year</span>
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
    <div className="grid content-center gap-4 md:min-h-[24rem] md:gap-5">
      <div className="fw-mint-panel rounded-[1.75rem] border p-5 md:p-8">
        <div className="fw-icon-chip mb-4 md:mb-5">
          <Sparkles className="h-6 w-6" />
        </div>
        <h2 className="fw-heading max-w-2xl text-[1.75rem] leading-tight md:text-4xl">
          A few answers turn FuelWell into your daily decision system.
        </h2>
        <p className="mt-3 max-w-2xl text-sm font-semibold leading-6 text-ink-muted md:mt-4 md:text-base md:leading-7">
          Setup takes a few minutes. You will leave with calorie and macro
          targets, food preferences, and enough context for the coach to make
          useful suggestions immediately.
        </p>
      </div>
      <div className="hidden gap-3 md:grid md:grid-cols-3">
        <MiniMetric icon={Target} label="Targets" value="Calories + macros" />
        <MiniMetric icon={ChefHat} label="Food" value="Diet + allergies" />
        <MiniMetric icon={Sparkles} label="Coach" value="Coach guidance" />
      </div>
    </div>
  );
}

/**
 * Segmented step meter. One segment per step so the user can see how much of
 * the intake is left at a glance; the current segment is widened, tinted and
 * lifted so "where am I" survives a glance on a 320px screen. Segments settle
 * in sequence (a few ms apart) so advancing a step reads as forward motion
 * rather than an instant repaint — `prefers-reduced-motion` flattens it.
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
      className={cn(
        "flex h-2.5 items-center gap-[3px] sm:gap-1",
        className
      )}
    >
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          style={{ transitionDelay: `${Math.min(index, 16) * 14}ms` }}
          className={cn(
            "min-w-0 flex-1 rounded-full transition-all duration-500 ease-out-soft",
            index === current
              ? "h-2.5 bg-gradient-to-r from-primary-500 to-teal-500 shadow-e1 ring-1 ring-inset ring-primary-600/25"
              : index < current
                ? "h-1.5 bg-primary-400"
                : "h-1 bg-surface-sunken ring-1 ring-inset ring-hairline"
          )}
        />
      ))}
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
    <div className="space-y-6">
      <div>
        <h3 className="fw-heading text-2xl md:text-4xl">{title}</h3>
        <p className="mt-2 max-w-2xl text-base font-semibold leading-7 text-ink-muted">
          {subtitle}
        </p>
      </div>
      {children}
    </div>
  );
}

/**
 * Selection is carried four ways at once — fill, 2px ring, a solid check
 * badge, and a tinted rule down the leading edge — because a single tint is
 * easy to misread on a phone in daylight. `tone` keeps the allergy step's
 * coral selection internally consistent instead of pairing a coral tile with
 * a green check.
 */
function OptionTile({
  selected,
  onClick,
  icon: Icon,
  title,
  description,
  tone = "primary",
}: {
  selected: boolean;
  onClick: () => void;
  icon: LucideIcon;
  title: string;
  description?: string;
  tone?: "primary" | "accent";
}) {
  const toneStyles =
    tone === "accent"
      ? {
          tile: "bg-accent-50 text-accent-800 shadow-e1 ring-2 ring-accent-500",
          edge: "bg-accent-500",
          plate: "bg-surface text-accent-700 ring-accent-200",
          badge: "bg-accent-600 text-white",
          description: "text-accent-700",
        }
      : {
          tile: "bg-primary-50 text-primary-900 shadow-e1 ring-2 ring-primary-600",
          edge: "bg-primary-600",
          plate: "bg-surface text-primary-700 ring-primary-200",
          badge: "bg-primary-600 text-white",
          description: "text-primary-800",
        };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "fw-press group relative flex min-h-20 w-full min-w-0 items-center gap-3 overflow-hidden rounded-[1.35rem] p-4 pl-[1.125rem] text-left ring-inset",
        selected
          ? toneStyles.tile
          : "bg-surface-subtle text-ink-muted ring-1 ring-hairline-strong hover:bg-surface hover:ring-primary-200"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-2 left-0 w-1 rounded-full transition-all duration-200 ease-out-soft",
          selected ? cn("opacity-100", toneStyles.edge) : "opacity-0"
        )}
      />
      <span
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-[1rem] ring-1 ring-inset transition-colors duration-200 ease-out-soft",
          selected
            ? toneStyles.plate
            : "bg-surface text-ink-subtle ring-hairline group-hover:text-primary-600"
        )}
      >
        <Icon className="h-5 w-5" strokeWidth={2} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-black text-ink">{title}</span>
        {description && (
          <span
            className={cn(
              "mt-0.5 block text-sm font-semibold leading-6",
              selected ? toneStyles.description : "text-ink-muted"
            )}
          >
            {description}
          </span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all duration-200 ease-spring",
          selected
            ? cn("scale-100 opacity-100 shadow-e1", toneStyles.badge)
            : "scale-75 bg-transparent text-transparent opacity-0 ring-1 ring-inset ring-hairline-strong group-hover:opacity-60"
        )}
      >
        <Check className="h-4 w-4" strokeWidth={3} />
      </span>
    </button>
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
    <div className="mt-8 rounded-[1.75rem] bg-white/[0.08] p-5 ring-1 ring-inset ring-white/10">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.6875rem] font-black uppercase tracking-[0.16em] text-primary-100">
            Live preview
          </p>
          <h2 className="mt-1 text-xl font-black text-white">
            {macros ? (
              <>
                <span className="tabular-nums">{macros.calories}</span> kcal plan
              </>
            ) : (
              "Plan unlocks soon"
            )}
          </h2>
        </div>
        <div
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-[1rem] ring-1 ring-inset transition-colors duration-300 ease-out-soft",
            macros
              ? "bg-primary-400 text-primary-950 ring-primary-300/50"
              : "bg-white/10 text-white/60 ring-white/10"
          )}
        >
          {macros ? (
            <BadgeCheck className="h-6 w-6" strokeWidth={2} />
          ) : (
            <Lock className="h-6 w-6" strokeWidth={2} />
          )}
        </div>
      </div>

      {macros ? (
        <div className="mt-5 space-y-3">
          <PreviewSplitBar macros={macros} />
          <div className="grid gap-2">
            <PreviewRow label="Protein" value={`${macros.protein}g`} color="bg-sky-200" />
            <PreviewRow label="Carbs" value={`${macros.carbs}g`} color="bg-lemon-200" />
            <PreviewRow label="Fat" value={`${macros.fat}g`} color="bg-accent-300" />
          </div>
        </div>
      ) : (
        <p className="mt-4 text-sm font-semibold leading-6 text-white/65">
          Complete age, body context, activity, and goal to see the starting
          targets before saving.
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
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

function PreviewRow({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-white/10 px-3 py-2">
      <div className="flex min-w-0 items-center gap-2">
        <span aria-hidden="true" className={cn("h-2.5 w-2.5 shrink-0 rounded-full", color)} />
        <span className="truncate text-sm font-bold text-white/75">{label}</span>
      </div>
      <span className="shrink-0 text-sm font-black tabular-nums text-white">{value}</span>
    </div>
  );
}

/**
 * Share-of-calories bar for the dark plan panel. Every segment comes from the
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
      <div className="relative h-2.5 overflow-hidden rounded-full bg-white/10">
        <div className="flex h-full gap-0.5">
          <span
            className="min-w-0.5 bg-sky-200 transition-[width] duration-700 ease-out-soft"
            style={{ width: `${split.proteinPct}%` }}
          />
          <span
            className="min-w-0.5 bg-lemon-200 transition-[width] duration-700 ease-out-soft"
            style={{ width: `${split.carbsPct}%` }}
          />
          <span
            className="min-w-0.5 bg-accent-300 transition-[width] duration-700 ease-out-soft"
            style={{ width: `${split.fatPct}%` }}
          />
        </div>
        <QuarterTicks className="bg-primary-950/35" />
      </div>
      <p className="mt-2 text-[0.6875rem] font-bold tabular-nums text-white/60">
        {split.proteinPct}% protein · {split.carbsPct}% carbs · {split.fatPct}% fat
      </p>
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

/** Light-surface twin of PreviewSplitBar, for the plan review + celebration. */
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
    { label: "Protein", pct: split.proteinPct, dot: "bg-sky-500" },
    { label: "Carbs", pct: split.carbsPct, dot: "bg-lemon-500" },
    { label: "Fat", pct: split.fatPct, dot: "bg-accent-500" },
  ];

  return (
    <div className={cn("rounded-[1.35rem] bg-surface-muted p-4 ring-1 ring-inset ring-hairline", className)}>
      <p className="text-left text-[0.6875rem] font-black uppercase tracking-[0.14em] text-ink-muted">
        Share of calories
      </p>
      <div
        role="img"
        aria-label={`Calorie split: ${split.proteinPct}% protein, ${split.carbsPct}% carbs, ${split.fatPct}% fat.`}
        className="relative mt-2 h-2.5 overflow-hidden rounded-full bg-surface-sunken ring-1 ring-inset ring-hairline"
      >
        <div className="flex h-full gap-0.5">
          <span
            className="min-w-0.5 bg-sky-500 transition-[width] duration-700 ease-out-soft"
            style={{ width: `${split.proteinPct}%` }}
          />
          <span
            className="min-w-0.5 bg-lemon-500 transition-[width] duration-700 ease-out-soft"
            style={{ width: `${split.carbsPct}%` }}
          />
          <span
            className="min-w-0.5 bg-accent-500 transition-[width] duration-700 ease-out-soft"
            style={{ width: `${split.fatPct}%` }}
          />
        </div>
        <QuarterTicks className="bg-surface/60" />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
        {legend.map((entry) => (
          <span key={entry.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", entry.dot)} />
            <span className="text-xs font-bold text-ink-muted">
              {entry.label} <span className="tabular-nums text-ink">{entry.pct}%</span>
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
        "rounded-full px-3 py-1.5 text-xs font-black",
        pending
          ? "border border-dashed border-white/25 bg-transparent text-white/50"
          : "bg-white/10 text-white/75 ring-1 ring-inset ring-white/10"
      )}
    >
      {label}
    </span>
  );
}

function InsightRow({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <div className="fw-soft-row flex gap-4 p-4">
      <div className="fw-icon-chip h-11 w-11 shrink-0 rounded-[1rem] ring-1 ring-inset ring-primary-200/70">
        <Icon className="h-5 w-5" strokeWidth={2} />
      </div>
      <div className="min-w-0">
        <p className="font-black text-ink">{title}</p>
        <p className="mt-1 text-sm font-semibold leading-6 text-ink-muted">{body}</p>
      </div>
    </div>
  );
}

function MiniMetric({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="fw-soft-row flex items-center gap-3 p-4">
      <div className="fw-icon-chip h-10 w-10 shrink-0 rounded-[0.95rem] ring-1 ring-inset ring-primary-200/70">
        <Icon className="h-[1.125rem] w-[1.125rem]" strokeWidth={2} />
      </div>
      <div className="min-w-0">
        <p className="text-[0.6875rem] font-black uppercase tracking-[0.14em] text-ink-muted">{label}</p>
        <p className="truncate text-base font-black leading-tight text-ink">{value}</p>
      </div>
    </div>
  );
}

function MacroTile({
  color,
  label,
  value,
  className,
  style,
}: {
  color: "protein" | "carbs" | "fat";
  label: string;
  value: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const styles = {
    protein: "bg-sky-50 text-sky-700 ring-sky-100",
    carbs: "bg-lemon-50 text-lemon-700 ring-lemon-100",
    fat: "bg-accent-50 text-accent-700 ring-accent-100",
  };
  const dots = {
    protein: "bg-sky-500",
    carbs: "bg-lemon-500",
    fat: "bg-accent-500",
  };
  return (
    <div
      className={cn("rounded-[1.35rem] p-4 text-left ring-1 ring-inset", styles[color], className)}
      style={style}
    >
      <p className="flex items-baseline gap-1 text-2xl font-black md:text-3xl">
        <span className="tabular-nums">{value}</span>
        <span className="text-base font-black opacity-70">g</span>
      </p>
      {/* The dot ties the tile to its segment in the share-of-calories bar
          below; without it the two readings look like unrelated widgets. */}
      <p className="mt-1 flex items-center gap-1.5 text-sm font-black">
        <span aria-hidden="true" className={cn("h-2 w-2 shrink-0 rounded-full", dots[color])} />
        {label}
      </p>
    </div>
  );
}

function SummaryPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="fw-soft-row p-4">
      <p className="text-[0.6875rem] font-black uppercase tracking-[0.14em] text-ink-muted">{label}</p>
      <p className="mt-1 text-base font-black capitalize text-ink">{value}</p>
    </div>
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
