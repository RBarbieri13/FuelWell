"use client";

import { useSessionOwner } from "@/components/auth/preview-identity";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { confirmSessionOwner, IDENTITY_UNAVAILABLE_MESSAGE } from "@/lib/client-identity";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/card";
import {
  Button,
  buttonBaseStyles,
  buttonSizeStyles,
  buttonVariantStyles,
} from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { ListCard } from "@/components/ui/list-card";
import { MintBlock } from "@/components/ui/mint-block";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";
import {
  clearPreferencesForUser,
  getPreferences,
  mergePreferences,
  usePreferences,
} from "@/lib/use-preferences";
import { useUnits, type UnitSystem } from "./use-units";
import { CoachActivity } from "./coach-activity";
import {
  DEFAULT_SETTINGS_SECTION,
  resolveSettingsSection,
  SETTINGS_SECTIONS,
  searchSettings,
  settingsSection,
  type SettingsSectionId,
} from "./settings-sections";
import { InitialsAvatar, NavRow, SoonTag } from "@/components/layout/nav-row";
import { dangerFillClass, useSignOut } from "@/components/layout/sign-out-sheet";
import { Sheet } from "@/components/ui/sheet";
import { FacetChoices } from "@/components/patterns/facet-bar";
import { useUndoToast } from "@/components/ui/toast";
import { initialsFor } from "@/lib/initials";
import { foodRulesUpdate, type FoodRulesChange } from "@/components/settings/food-rules";
import { useGoalContextStore } from "@/lib/use-goal-context";
import {
  readPreviewOnboardingOverride,
  usePreviewOnboardingOverride,
  writePreviewOnboardingOverride,
  type PreviewOnboardingOverride,
} from "@/lib/preview-onboarding";
import {
  GOAL_AGGRESSIVENESS_OPTIONS,
  type ActivityLevel,
  type Gender,
  type Goal,
} from "@/lib/macros";
import { SAMPLE_TARGETS, todayIsoDate, type MacroTargets } from "@/lib/fuelwell-data";
import {
  intensityForGoal,
  intensityOptionsForGoal,
  planTargetSave,
  targetHeightCm,
  targetWeightKg,
  type TargetDrivers,
} from "@/lib/target-save";
import { addBodyLogEntry, clearBodyLogWeight, getBodyLogSnapshot } from "@/lib/use-body-log";
import { LB_PER_KG } from "@/lib/progress-view";
import {
  User,
  Mail,
  Ruler,
  Salad,
  ShieldAlert,
  Bell,
  CalendarDays,
  ChefHat,
  Clock3,
  Download,
  CreditCard,
  HelpCircle,
  LogOut,
  Info,
  MapPin,
  MessageCircle,
  Save,
  Scale,
  Shield,
  SlidersHorizontal,
  Target,
  Trash2,
  Watch,
  Dumbbell,
  Activity,
  ChevronLeft,
  ChevronRight,
  LifeBuoy,
  Search,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { GOAL_SELECT_OPTIONS } from "@/lib/goal-labels";
import { isNewPreviewUser, previewKeySegment, useIsNewPreviewUser } from "@/lib/preview-user-kind";
import { useLatestWeight } from "@/lib/latest-weight";
import {
  GoalChangeConfirmationRequiredError,
  clearUserScopedIdentityCaches,
  combineHeightParts,
  normalizeAllergies,
  normalizeDisplayName,
  normalizeGoalTimeline,
  splitHeightInches,
  toggleAllergySelection,
  updateProfileAndVerify,
  type GoalChangeConfirmation,
  type ProfileUpdateClient,
} from "@/lib/profile-preferences";

interface SettingsClientProps {
  email: string;
  displayName: string;
  isPreview: boolean;
  appVersion: string;
  initialIntakePreferences?: Record<string, unknown>;
  initialProfileInputs?: Partial<ProfileInputs>;
  initialUnits?: UnitSystem;
  /** Shown on the Targets and goal row. */
  calorieTarget?: number;
  /** The signed-in member's stored daily targets; a save leaves them alone unless an input that drives them changed. */
  storedTargets?: MacroTargets;
}

type IntakePreferences = {
  goalTimeline: string;
  nutritionAggressiveness: string;
  dietFlexibility: string;
  groceryBudget: string;
  cookingHabits: string;
  workoutLocation: string;
  equipmentAccess: string;
  checkInPreference: string;
  coachStyle: string;
};

type ProfileInputs = {
  dateOfBirth: string;
  gender: Gender;
  heightIn: number;
  weightLb: number;
  activityLevel: ActivityLevel;
  goal: Goal;
  dietaryPreference: string;
  allergies: string;
  mealsPerDay: number;
  experienceLevel: string;
};

const PREVIEW_PROFILE_INPUTS_PREFIX = "fuelwell:preview-profile-inputs";
const PREVIEW_INTAKE_PREFERENCES_PREFIX = "fuelwell:preview-intake-preferences";

// A new preview user's answers are kept apart from the sample user's on the same device.
function previewProfileInputsKey() {
  return `${PREVIEW_PROFILE_INPUTS_PREFIX}${previewKeySegment()}`;
}

function previewIntakePreferencesKey() {
  return `${PREVIEW_INTAKE_PREFERENCES_PREFIX}${previewKeySegment()}`;
}

const DEFAULT_INTAKE: IntakePreferences = {
  goalTimeline: "steady",
  nutritionAggressiveness: "steady_loss",
  dietFlexibility: "balanced",
  groceryBudget: "moderate",
  cookingHabits: "mix",
  workoutLocation: "gym_home",
  equipmentAccess: "full_gym",
  checkInPreference: "event_driven",
  coachStyle: "direct_supportive",
};

// Body figures default to "not set" (0 or empty): nobody is shown or scored
// against a made-up weight, height or birthday.
const DEFAULT_PROFILE_INPUTS: ProfileInputs = {
  dateOfBirth: "",
  gender: "other",
  heightIn: 0,
  weightLb: 0,
  activityLevel: "moderate",
  goal: "lose",
  dietaryPreference: "none",
  allergies: "",
  mealsPerDay: 3,
  experienceLevel: "intermediate",
};

// Mirrors the onboarding allergy step so both surfaces speak the same language.
const ALLERGY_CHIP_OPTIONS = [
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

const FOOD_STYLE_OPTIONS: Array<[string, string]> = [
  ["none", "No preference"],
  ["vegetarian", "Vegetarian"],
  ["vegan", "Vegan"],
  ["pescatarian", "Pescatarian"],
  ["keto", "Keto"],
  ["paleo", "Paleo"],
];

const CHECK_IN_OPTIONS = [
  { value: "event_driven", label: "Only when useful" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
];

const EQUIPMENT_ACCESS_OPTIONS = [
  { value: "full_gym", label: "Full gym" },
  { value: "barbell", label: "Barbell + rack" },
  { value: "dumbbell", label: "Dumbbells" },
  { value: "none", label: "Bodyweight only" },
  { value: "outdoors", label: "Outdoor cardio" },
];

const INTAKE_GROUPS = [
  {
    key: "goalTimeline",
    label: "Goal timeline",
    icon: Clock3,
    options: [
      { value: "patient", label: "Patient" },
      { value: "steady", label: "Steady" },
      { value: "aggressive", label: "Aggressive" },
    ],
  },
  {
    key: "nutritionAggressiveness",
    label: "Goal aggressiveness",
    icon: SlidersHorizontal,
    options: GOAL_AGGRESSIVENESS_OPTIONS.map((option) => ({
      value: option.value,
      label: option.shortLabel,
    })),
  },
  {
    key: "dietFlexibility",
    label: "Diet flexibility",
    icon: Salad,
    options: [
      { value: "structured", label: "Structured" },
      { value: "balanced", label: "Balanced" },
      { value: "flexible", label: "Flexible" },
    ],
  },
  {
    key: "groceryBudget",
    label: "Grocery budget",
    icon: ChefHat,
    options: [
      { value: "budget", label: "Budget" },
      { value: "moderate", label: "Moderate" },
      { value: "premium", label: "Premium" },
    ],
  },
  {
    key: "cookingHabits",
    label: "Cooking habits",
    icon: CalendarDays,
    options: [
      { value: "simple", label: "Simple prep" },
      { value: "mix", label: "Mix" },
      { value: "cook_often", label: "Cook often" },
    ],
  },
  {
    key: "workoutLocation",
    label: "Workout location",
    icon: MapPin,
    options: [
      { value: "gym", label: "Gym" },
      { value: "home", label: "Home" },
      { value: "outdoors", label: "Outdoors" },
      { value: "gym_home", label: "Gym + home" },
    ],
  },
  {
    key: "checkInPreference",
    label: "Check-ins",
    icon: Bell,
    options: CHECK_IN_OPTIONS,
  },
  {
    key: "coachStyle",
    label: "Coach style",
    icon: MessageCircle,
    options: [
      { value: "direct_supportive", label: "Direct + supportive" },
      { value: "data_first", label: "Data first" },
      { value: "encouraging", label: "Encouraging" },
    ],
  },
] satisfies Array<{
  key: keyof IntakePreferences;
  label: string;
  icon: typeof Clock3;
  options: Array<{ value: string; label: string }>;
}>;

const SECTION_ICONS: Record<SettingsSectionId, LucideIcon> = {
  account: User,
  targets: Target,
  units: Ruler,
  "coach-preferences": Sparkles,
  "check-ins": Bell,
  "coach-activity": Activity,
  garmin: Watch,
  data: Shield,
  help: LifeBuoy,
};

const SECTION_SUBTITLES: Partial<Record<SettingsSectionId, string>> = {
  targets: "These drive your calorie and macro targets, workout estimates and coach advice. Save when you are done.",
  units: "How FuelWell measures and what it cooks for you.",
  "coach-preferences": "Your setup answers. Coach uses them for meals, groceries and workouts.",
  "check-ins": "How often Coach checks in with you.",
  "coach-activity": "What Coach did for you and what it remembers.",
  garmin: "Bring activity, sleep and recovery into your plan.",
  data: "Your data, what Coach can use, and your plan.",
  help: "Get help and see which version you are on.",
};

const DELETE_LOSSES = [
  "Every meal, workout and weigh-in",
  "Your plan, targets and preferences",
  "Coach history and attachments",
];

function normalizeIntakePreferences(raw?: Record<string, unknown>): IntakePreferences {
  const normalized = {
    ...DEFAULT_INTAKE,
    ...(raw ?? {}),
  } as IntakePreferences;
  normalized.goalTimeline = normalizeGoalTimeline(normalized.goalTimeline);
  return normalized;
}

export function normalizeProfileInputs(raw?: Partial<ProfileInputs>): ProfileInputs {
  // A signed-in member's empty column arrives as an explicit undefined; it must
  // fall back to "not set", not survive the spread as undefined or NaN.
  const given = Object.fromEntries(
    Object.entries(raw ?? {}).filter(([, value]) => value !== undefined && value !== null && !Number.isNaN(value)),
  ) as Partial<ProfileInputs>;
  const normalized = {
    ...DEFAULT_PROFILE_INPUTS,
    ...given,
  };
  normalized.allergies = normalizeAllergies(parseCommaList(normalized.allergies)).join(", ");
  return normalized;
}

/** The body figures targets are worked out from; empty means saving would invent one. */
export function missingBodyInputs(inputs: Pick<ProfileInputs, "weightLb" | "heightIn" | "dateOfBirth">) {
  const missing: string[] = [];
  if (!(inputs.weightLb > 0)) missing.push("weight");
  if (!(inputs.heightIn > 0)) missing.push("height");
  if (!inputs.dateOfBirth) missing.push("date of birth");
  return missing;
}

/** Setup answers in the shape the Targets form edits, for a new preview user. */
export function profileInputsFromSetup(data: PreviewOnboardingOverride["data"] | undefined): Partial<ProfileInputs> {
  if (!data) return {};
  const inputs: Partial<ProfileInputs> = {};
  if (data.dateOfBirth) inputs.dateOfBirth = data.dateOfBirth;
  if (Number(data.weightLb) > 0) inputs.weightLb = Number(data.weightLb);
  if (Number(data.heightIn) > 0) inputs.heightIn = Number(data.heightIn);
  if (data.goal) inputs.goal = data.goal as Goal;
  if (data.activityLevel) inputs.activityLevel = data.activityLevel as ActivityLevel;
  if (data.dietaryPreference) inputs.dietaryPreference = data.dietaryPreference;
  if (Array.isArray(data.allergies)) inputs.allergies = data.allergies.filter((item: string) => item !== "None").join(", ");
  const extra = data as Record<string, unknown>;
  if (typeof extra.gender === "string" && extra.gender) inputs.gender = extra.gender as Gender;
  if (typeof extra.mealsPerDay === "number") inputs.mealsPerDay = extra.mealsPerDay;
  if (typeof extra.experienceLevel === "string" && extra.experienceLevel) inputs.experienceLevel = extra.experienceLevel;
  return inputs;
}

function fitIntake(intake: IntakePreferences, goal: Goal): IntakePreferences {
  return { ...intake, nutritionAggressiveness: intensityForGoal(goal, intake.nutritionAggressiveness) };
}

function targetDriversFrom(inputs: ProfileInputs, intensity: string): TargetDrivers {
  return {
    gender: inputs.gender,
    weightLb: inputs.weightLb,
    heightIn: inputs.heightIn,
    dateOfBirth: inputs.dateOfBirth,
    activityLevel: inputs.activityLevel,
    goal: inputs.goal,
    intensity: intensityForGoal(inputs.goal, intensity),
  };
}

// Preview keeps saved targets in the setup override; the default sample user without one is on the sample targets.
function previewStoredTargets(override: PreviewOnboardingOverride | null): MacroTargets | null {
  const { calories, protein, carbs, fat } = override?.macros ?? {};
  if (calories && protein && carbs && fat) return { calories, protein, carbs, fat };
  return isNewPreviewUser() ? null : SAMPLE_TARGETS;
}

function lbToKg(value: number) {
  return Math.round((value / 2.20462) * 10) / 10;
}

function kgToLb(value: number) {
  return Math.round(value * 2.20462 * 10) / 10;
}

function inchesToCm(value: number) {
  return Math.round(value * 2.54);
}

function cmToInches(value: number) {
  return Math.round((value / 2.54) * 10) / 10;
}

function parseCommaList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function isUnitSystem(value: unknown): value is UnitSystem {
  return value === "metric" || value === "imperial";
}

function readPreviewStorage<T>(key: string): T | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writePreviewStorage<T>(key: string, value: T) {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Preview storage is best-effort; private browsing can reject writes.
  }
}

export function SettingsClient({
  email,
  displayName,
  isPreview,
  appVersion,
  initialIntakePreferences,
  initialProfileInputs,
  initialUnits,
  calorieTarget,
  storedTargets,
}: SettingsClientProps) {
  const router = useRouter();
  const expectedOwner = useSessionOwner();
  const { units, setUnits } = useUnits();
  const { allergies } = usePreferences();
  const {
    integrationSummary,
    enablePreviewGarminSummary,
    disconnectIntegrationSummary,
  } = useGoalContextStore();
  const [displayNameValue, setDisplayNameValue] = useState(displayName);
  const [intakePrefs, setIntakePrefs] = useState<IntakePreferences>(() =>
    fitIntake(normalizeIntakePreferences(initialIntakePreferences), normalizeProfileInputs(initialProfileInputs).goal)
  );
  const [profileInputs, setProfileInputs] = useState<ProfileInputs>(() =>
    normalizeProfileInputs(initialProfileInputs)
  );
  const [savingIntake, setSavingIntake] = useState(false);
  const [savedIntake, setSavedIntake] = useState(false);
  const [savingHealth, setSavingHealth] = useState(false);
  const [savedHealth, setSavedHealth] = useState(false);
  const [intakeError, setIntakeError] = useState<string | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  // What the health profile form held at the last load or save, so cancelling a
  // target change can put the form back to the stored values.
  const [storedHealthForm, setStoredHealthForm] = useState(() => ({
    displayName,
    profileInputs: normalizeProfileInputs(initialProfileInputs),
    intakePrefs: fitIntake(normalizeIntakePreferences(initialIntakePreferences), normalizeProfileInputs(initialProfileInputs).goal),
  }));
  // The inputs the stored targets were worked out from (re-audit B2). The latest
  // weigh-in fills the weight field but not this, so a moved weight counts as a change.
  const [targetBasis, setTargetBasis] = useState<TargetDrivers>(() => {
    const inputs = normalizeProfileInputs(initialProfileInputs);
    return targetDriversFrom(inputs, normalizeIntakePreferences(initialIntakePreferences).nutritionAggressiveness);
  });
  const [knownTargets, setKnownTargets] = useState<MacroTargets | null>(storedTargets ?? null);
  const initialGoal = useRef(normalizeProfileInputs(initialProfileInputs).goal);
  // The Save button that asked for a target confirmation gets focus back when the sheet closes.
  const confirmOpener = useRef<HTMLElement | null>(null);
  const [savingFoodRules, setSavingFoodRules] = useState(false);
  const [foodRulesNotice, setFoodRulesNotice] = useState<string | null>(null);
  const { showUndo, undoToast } = useUndoToast();
  const [foodRulesError, setFoodRulesError] = useState<string | null>(null);
  const [goalConfirmation, setGoalConfirmation] = useState<GoalChangeConfirmation | null>(null);
  const [goalConfirmationRenewed, setGoalConfirmationRenewed] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletePreparing, setDeletePreparing] = useState(false);
  const [deleteChallenge, setDeleteChallenge] = useState<{
    confirmationPhrase: string;
    expiresAt: string;
  } | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const section = resolveSettingsSection(searchParams.get("section"), "");
  const [query, setQuery] = useState("");
  const [otherAllergy, setOtherAllergy] = useState("");
  const [shownCalories, setShownCalories] = useState(calorieTarget);
  // Preview keeps its saved targets in the browser, where Profile and Today
  // read them, so the row reads the same copy on a fresh load.
  const previewOverride = usePreviewOnboardingOverride();
  const savedCalories = (isPreview ? Number(previewOverride?.macros?.calories) : 0) || shownCalories;
  const { requestSignOut, signOutSheet } = useSignOut({ preview: isPreview });
  const newPreviewUser = useIsNewPreviewUser();

  // Old links point at #anchors. Move them onto ?section= so the back link to
  // the hub is a real navigation, not a state the page keeps holding.
  useEffect(() => {
    const legacy = resolveSettingsSection(null, window.location.hash);
    if (legacy && !searchParams.get("section")) router.replace(`/app/settings?section=${legacy}`, { scroll: false });
  }, [router, searchParams]);

  useEffect(() => {
    if (initialUnits) setUnits(initialUnits);
  }, [initialUnits, setUnits]);

  useEffect(() => {
    if (!isPreview) return;

    const frame = requestAnimationFrame(() => {
      const savedProfileInputs = readPreviewStorage<
        Partial<ProfileInputs> & { displayName?: unknown }
      >(
        previewProfileInputsKey()
      );
      // Lead decision A: a new preview user's form starts from their setup answers,
      // never the sample person the server rendered.
      const setupInputs = isNewPreviewUser() ? profileInputsFromSetup(readPreviewOnboardingOverride()?.data) : null;
      const stored: Partial<typeof storedHealthForm> = {};
      if (savedProfileInputs || setupInputs) {
        stored.profileInputs = normalizeProfileInputs({ ...(setupInputs ?? {}), ...(savedProfileInputs ?? {}) });
        setProfileInputs(stored.profileInputs);
        if (typeof savedProfileInputs?.displayName === "string") {
          stored.displayName = savedProfileInputs.displayName;
          setDisplayNameValue(savedProfileInputs.displayName);
        }
      }

      // The completed intake quiz is the freshest identity source in preview:
      // without this, the name chosen during onboarding never shows up here.
      const onboardingName = readPreviewOnboardingOverride()?.data?.displayName?.trim();
      if (onboardingName && typeof savedProfileInputs?.displayName !== "string") {
        stored.displayName = onboardingName;
        setDisplayNameValue(onboardingName);
      }

      const savedIntakePreferences = readPreviewStorage<
        Partial<IntakePreferences> & { units?: unknown }
      >(previewIntakePreferencesKey());
      const goal = stored.profileInputs?.goal ?? initialGoal.current;
      if (savedIntakePreferences) {
        const { units: savedUnits, ...savedIntake } = savedIntakePreferences;
        stored.intakePrefs = fitIntake(normalizeIntakePreferences(savedIntake), goal);
        setIntakePrefs(stored.intakePrefs);
        if (isUnitSystem(savedUnits)) setUnits(savedUnits);
      } else if (setupInputs) {
        // A new preview user's intake answers are the ones setup worked their targets out from.
        const setupData = (readPreviewOnboardingOverride()?.data ?? {}) as Record<string, unknown>;
        const setupIntake = Object.fromEntries(
          Object.keys(DEFAULT_INTAKE).filter((key) => typeof setupData[key] === "string").map((key) => [key, setupData[key]]),
        );
        stored.intakePrefs = fitIntake(normalizeIntakePreferences(setupIntake), goal);
        setIntakePrefs(stored.intakePrefs);
      }
      if (stored.profileInputs || stored.intakePrefs) {
        setTargetBasis((basis) => ({
          ...(stored.profileInputs ? targetDriversFrom(stored.profileInputs, basis.intensity) : basis),
          intensity: intensityForGoal(goal, stored.intakePrefs?.nutritionAggressiveness ?? basis.intensity),
        }));
      }
      setStoredHealthForm((current) => ({ ...current, ...stored }));
    });
    return () => cancelAnimationFrame(frame);
  }, [isPreview, setUnits]);

  // First-load reconciliation: the Preferences card reads the local preference
  // store while the health profile shows the saved profile. Saving already
  // merges the two (see persistProfileInputs); do the same on initial read so
  // "No allergies recorded" never renders beside a profile restriction.
  useEffect(() => {
    const savedPreview = isPreview
      ? readPreviewStorage<Partial<ProfileInputs>>(previewProfileInputsKey())?.allergies
      : undefined;
    const setupAllergies = isPreview && isNewPreviewUser()
      ? profileInputsFromSetup(readPreviewOnboardingOverride()?.data).allergies ?? ""
      : undefined;
    const source =
      typeof savedPreview === "string" ? savedPreview : setupAllergies ?? initialProfileInputs?.allergies ?? "";
    const profileAllergies = normalizeAllergies(parseCommaList(source));
    if (profileAllergies.length === 0) return;

    const storedAllergies = getPreferences().allergies;
    const merged = normalizeAllergies([...storedAllergies, ...profileAllergies]);
    if (merged.length !== storedAllergies.length) {
      mergePreferences({ allergies: merged });
    }
  }, [isPreview, initialProfileInputs]);

  // Lead decision B: the weight field shows the latest weigh-in, as Today and
  // Profile do. A field the member is editing is left alone, and nothing is
  // recalculated until they press Save.
  const { weight: latestWeight } = useLatestWeight(
    !isPreview && initialProfileInputs?.weightLb ? initialProfileInputs.weightLb / 2.20462 : null,
  );
  const latestLb = latestWeight ? Math.round(latestWeight.lb * 10) / 10 : null;
  useEffect(() => {
    if (latestLb === null) return;
    const frame = requestAnimationFrame(() => {
      setStoredHealthForm((stored) => {
        setProfileInputs((current) =>
          current.weightLb === stored.profileInputs.weightLb ? { ...current, weightLb: latestLb } : current,
        );
        return { ...stored, profileInputs: { ...stored.profileInputs, weightLb: latestLb } };
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [latestLb]);

  // An allergy the coach saved lives only in preferences until the next
  // Targets save, so the chips show both lists and a change writes both.
  const allergyRules = normalizeAllergies([...parseCommaList(profileInputs.allergies), ...allergies]);

  function updateIntakePreference(key: keyof IntakePreferences, value: string) {
    setIntakePrefs((current) => ({ ...current, [key]: value }));
    setSavedIntake(false);
    setSavedHealth(false);
    setIntakeError(null);
    setHealthError(null);
  }

  function updateProfileInput<K extends keyof ProfileInputs>(key: K, value: ProfileInputs[K]) {
    setProfileInputs((current) => ({ ...current, [key]: value }));
    setSavedHealth(false);
    setHealthError(null);
  }

  function updateUnits(next: UnitSystem) {
    setUnits(next);
    setSavedIntake(false);
    setSavedHealth(false);
    setIntakeError(null);
    setHealthError(null);
  }

  function updateGoal(goal: Goal) {
    updateProfileInput("goal", goal);
    // Setup and Settings keep the intensity pointing the goal's way (re-audit B11).
    setIntakePrefs((current) => fitIntake(current, goal));
  }

  // Re-audit B3: a weight typed in Targets is today's weigh-in, through the store the
  // weigh-in sheet uses, so every screen shows it. Returns the undo for a failed save.
  async function recordWeighIn(): Promise<(() => Promise<unknown>) | null> {
    if (latestLb !== null && Math.abs(profileInputs.weightLb - latestLb) < 0.05) return null;
    const day = todayIsoDate();
    const previous = getBodyLogSnapshot().entries.find((entry) => entry.date === day)?.weightKg;
    const weightKg = units === "metric"
      ? lbToKg(profileInputs.weightLb)
      : Math.round((profileInputs.weightLb / LB_PER_KG) * 100) / 100;
    const result = await addBodyLogEntry({ date: day, weightKg });
    if (!result.ok) throw new Error("Your weight could not be saved as today's weigh-in, so nothing was changed. Try again.");
    return () => (typeof previous === "number" ? addBodyLogEntry({ date: day, weightKg: previous }) : clearBodyLogWeight(day));
  }

  async function persistProfileInputs(confirmation?: GoalChangeConfirmation) {
    const missing = missingBodyInputs(profileInputs);
    if (missing.length > 0) {
      throw new Error(`Add your ${missing.join(", ")} so FuelWell can work out your targets. Nothing was saved.`);
    }
    const foodRules = foodRulesUpdate({
      allergies: profileInputs.allergies,
      dietaryPreference: profileInputs.dietaryPreference,
    });
    const allergyList = foodRules.columns.allergies ?? [];
    const current = targetDriversFrom(profileInputs, intakePrefs.nutritionAggressiveness);
    const existingOverride = isPreview ? readPreviewOnboardingOverride() ?? {} : null;
    const plan = confirmation
      ? null
      : planTargetSave({ stored: isPreview ? previewStoredTargets(existingOverride) : knownTargets, basis: targetBasis, current });
    // A confirmed save reuses the exact targets the confirmation was issued for.
    const macroTargets = confirmation?.targets ?? (plan?.kind === "change" ? plan.targets : null);
    // Every target change is shown before it is saved. A change the server gates itself
    // goes to the server first, which answers with the signed confirmation to show.
    const askServer = !isPreview && plan?.kind === "change" && plan.impact.requiresConfirmation;
    if (plan?.kind === "change" && !askServer) {
      throw new GoalChangeConfirmationRequiredError({
        token: null, expiresAt: null, summary: plan.impact.summary, changes: plan.impact.changes, targets: plan.targets,
      });
    }
    const weightMoved = Math.abs(profileInputs.weightLb - targetBasis.weightLb) >= 0.05;
    const heightMoved = Math.abs(profileInputs.heightIn - targetBasis.heightIn) >= 0.05;
    const undoWeighIn = askServer ? null : await recordWeighIn();

    try {
      if (existingOverride) {
        writePreviewStorage(previewProfileInputsKey(), {
          ...profileInputs,
          displayName: displayNameValue,
        });
        writePreviewOnboardingOverride({
          ...existingOverride,
          data: {
            ...existingOverride.data,
            displayName: normalizeDisplayName(displayNameValue) ?? "",
            goal: profileInputs.goal,
            activityLevel: profileInputs.activityLevel,
            dietaryPreference: profileInputs.dietaryPreference,
          },
          ...(macroTargets ? { macros: macroTargets } : {}),
        });
      } else {
        const supabase = createClient();
        const owner = await confirmSessionOwner(expectedOwner, supabase);
        if (!owner.ok) throw new Error(owner.reason === "unavailable" ? IDENTITY_UNAVAILABLE_MESSAGE : "Your session changed. Please sign in again.");

        // Height and weight are written only when they changed: the form holds them in
        // other units, and a round trip would rewrite a stored figure nobody edited.
        await updateProfileAndVerify(
          supabase as unknown as ProfileUpdateClient,
          owner.userId,
          {
            display_name: normalizeDisplayName(displayNameValue),
            date_of_birth: profileInputs.dateOfBirth,
            gender: profileInputs.gender,
            ...(heightMoved ? { height_cm: targetHeightCm(profileInputs.heightIn) } : {}),
            ...(weightMoved ? { weight_kg: targetWeightKg(profileInputs.weightLb) } : {}),
            activity_level: profileInputs.activityLevel,
            goal: profileInputs.goal,
            dietary_preference: profileInputs.dietaryPreference,
            allergies: allergyList,
            meals_per_day: profileInputs.mealsPerDay,
            experience_level: profileInputs.experienceLevel,
            ...(macroTargets
              ? {
                  calorie_target: macroTargets.calories,
                  protein_target: macroTargets.protein,
                  carbs_target: macroTargets.carbs,
                  fat_target: macroTargets.fat,
                }
              : {}),
          },
          undefined,
          confirmation?.token ?? undefined
        );
        // The server took a change it did not need to gate; the weigh-in follows it.
        if (askServer) await recordWeighIn();
      }
    } catch (saveError) {
      await undoWeighIn?.();
      throw saveError;
    }
    mergePreferences(foodRules.preferences);
    if (macroTargets) {
      setShownCalories(macroTargets.calories);
      setKnownTargets(macroTargets);
    }
    setTargetBasis(current);
  }

  // Units and food edits one rule at a time and saves it at once, through the
  // same update Targets uses, so both sections and every suggestion agree.
  // A direct tap is undone from the toast (DECISIONS call 5); the undo is the
  // same kind of save, so it reaches the profile and suggestions too.
  async function saveFoodRules(change: FoodRulesChange, notice: string, undo?: FoodRulesChange) {
    const update = foodRulesUpdate(change);
    const previousInputs = profileInputs;
    const previousStored = storedHealthForm;
    setProfileInputs((current) => ({ ...current, ...update.inputs }));
    setStoredHealthForm((current) => ({ ...current, profileInputs: { ...current.profileInputs, ...update.inputs } }));
    setFoodRulesError(null);
    setFoodRulesNotice(null);
    setSavingFoodRules(true);
    try {
      if (isPreview) {
        const saved = readPreviewStorage<Partial<ProfileInputs>>(previewProfileInputsKey()) ?? {};
        writePreviewStorage(previewProfileInputsKey(), { ...previousStored.profileInputs, ...saved, ...update.inputs });
        const override = readPreviewOnboardingOverride();
        if (override && update.inputs.dietaryPreference !== undefined) {
          writePreviewOnboardingOverride({
            ...override,
            data: { ...override.data, dietaryPreference: update.inputs.dietaryPreference },
          });
        }
      } else {
        const supabase = createClient();
        const owner = await confirmSessionOwner(expectedOwner, supabase);
        if (!owner.ok) throw new Error(owner.reason === "unavailable" ? IDENTITY_UNAVAILABLE_MESSAGE : "Your session changed. Please sign in again.");
        const profileClient = supabase as unknown as ProfileUpdateClient;
        if (update.columns.allergies) {
          await updateProfileAndVerify(profileClient, owner.userId, { allergies: update.columns.allergies });
        }
        if (update.columns.dietary_preference !== undefined) {
          await updateProfileAndVerify(profileClient, owner.userId, { dietary_preference: update.columns.dietary_preference });
        }
      }
      if (update.preferences.allergies && !(await mergePreferences(update.preferences))) {
        setFoodRulesError("Saved to your profile, but suggestions have not picked it up yet. Refresh before relying on it.");
        return;
      }
      if (undo) showUndo(notice, () => void saveFoodRules(undo, "Change undone."));
      else setFoodRulesNotice(notice);
    } catch (saveError) {
      setProfileInputs(previousInputs);
      setStoredHealthForm(previousStored);
      setFoodRulesError(saveError instanceof Error ? saveError.message : "That change did not save. Try again.");
    } finally {
      setSavingFoodRules(false);
    }
  }

  function toggleFoodAllergy(option: string) {
    const current = allergyRules;
    const had = current.some((allergy) => allergy.toLocaleLowerCase() === option.toLocaleLowerCase());
    void saveFoodRules(
      { allergies: toggleAllergySelection(current, option).join(", ") },
      had ? `${option} removed. Suggestions can include it again.` : `${option} added. Every suggestion avoids it now.`,
      { allergies: current.join(", ") },
    );
  }

  async function persistIntakePreferences() {
    const intakePayload = { ...intakePrefs, units };

    if (isPreview) {
      writePreviewStorage(previewIntakePreferencesKey(), intakePayload);
      return;
    }

    const supabase = createClient();
    const owner = await confirmSessionOwner(expectedOwner, supabase);
    if (!owner.ok) throw new Error(owner.reason === "unavailable" ? IDENTITY_UNAVAILABLE_MESSAGE : "Your session changed. Please sign in again.");

    const { data, error } = await supabase
      .from("profiles")
      .select("preferences_jsonb")
      .eq("id", owner.userId)
      .single();
    if (error) throw new Error(error.message);
    const current = (data?.preferences_jsonb ?? {}) as Record<string, unknown>;
    const preferencesJsonb = {
          ...current,
          units,
          onboarding: {
            ...((current.onboarding ?? {}) as Record<string, unknown>),
            ...intakePrefs,
            goalTimeline: normalizeGoalTimeline(intakePrefs.goalTimeline),
          },
        };
    await updateProfileAndVerify(
      supabase as unknown as ProfileUpdateClient,
      owner.userId,
      { preferences_jsonb: preferencesJsonb }
    );
  }

  async function saveIntakePreferences() {
    // The intensity drives the targets, so changing it saves through Targets and its confirm.
    if (intensityForGoal(profileInputs.goal, intakePrefs.nutritionAggressiveness) !== targetBasis.intensity) {
      return saveHealthProfile();
    }
    setSavingIntake(true);
    setSavedIntake(false);
    setIntakeError(null);
    try {
      await persistIntakePreferences();
      setSavedIntake(true);
      setStoredHealthForm((current) => ({ ...current, intakePrefs }));
    } catch (saveError) {
      setIntakeError(saveError instanceof Error ? saveError.message : "Preferences save failed.");
    } finally {
      setSavingIntake(false);
    }
  }

  async function saveHealthProfile(confirmation?: GoalChangeConfirmation) {
    if (!confirmation && document.activeElement instanceof HTMLElement) confirmOpener.current = document.activeElement;
    setSavingHealth(true);
    setSavingIntake(true);
    setSavedHealth(false);
    setSavedIntake(false);
    setHealthError(null);
    setIntakeError(null);
    try {
      await persistProfileInputs(confirmation);
      await persistIntakePreferences();
      setSavedHealth(true);
      setSavedIntake(true);
      setGoalConfirmation(null);
      setStoredHealthForm({ displayName: displayNameValue, profileInputs, intakePrefs });
    } catch (saveError) {
      if (saveError instanceof GoalChangeConfirmationRequiredError) {
        // Nothing was saved. A second request while confirming means the first
        // confirmation expired or the stored targets moved, so show the new one.
        setGoalConfirmation(saveError.confirmation);
        setGoalConfirmationRenewed(Boolean(confirmation?.token));
      } else {
        setGoalConfirmation(null);
        setHealthError(saveError instanceof Error ? saveError.message : "Profile save failed.");
      }
    } finally {
      setSavingHealth(false);
      setSavingIntake(false);
    }
  }

  function cancelGoalChange() {
    setGoalConfirmation(null);
    setDisplayNameValue(storedHealthForm.displayName);
    setProfileInputs(storedHealthForm.profileInputs);
    setIntakePrefs(storedHealthForm.intakePrefs);
  }

  async function handleExportData() {
    if (isPreview) {
      setExportError("Sign in to download a real account export.");
      setExportMessage(null);
      return;
    }

    setExportingData(true);
    setExportMessage(null);
    setExportError(null);

    setExportMessage("Your export is opening. On iPhone, choose where to save or share it.");
    // WKWebView intercepts this attachment navigation to open the native share sheet.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/api/account/export");
    window.setTimeout(() => setExportingData(false), 800);
  }

  async function openDeleteDialog() {
    if (isPreview) {
      setDeleteError("Sign in to delete a real FuelWell account.");
      return;
    }

    setDeleteDialogOpen(true);
    setDeletePreparing(true);
    setDeleteConfirmation("");
    setDeleteChallenge(null);
    setDeleteError(null);

    try {
      const response = await fetch("/api/account/delete", {
        method: "POST",
        cache: "no-store",
      });
      const payload = (await response.json()) as {
        error?: string;
        confirmationPhrase?: string;
        expiresAt?: string;
      };
      if (!response.ok || !payload.confirmationPhrase || !payload.expiresAt) {
        throw new Error(payload.error ?? "Could not start account deletion.");
      }
      setDeleteChallenge({
        confirmationPhrase: payload.confirmationPhrase,
        expiresAt: payload.expiresAt,
      });
    } catch (error) {
      setDeleteError(
        error instanceof Error ? error.message : "Could not start account deletion."
      );
    } finally {
      setDeletePreparing(false);
    }
  }

  async function confirmDeleteAccount() {
    if (!deleteChallenge) return;

    setDeleteSubmitting(true);
    setDeleteError(null);
    const supabase = createClient();

    try {
      const response = await fetch("/api/account/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirmation: deleteConfirmation }),
      });
      const payload = (await response.json()) as { error?: string; deleted?: boolean; deletedUserId?: string };
      if (!response.ok || !payload.deleted || !payload.deletedUserId) {
        throw new Error(payload.error ?? "Account deletion failed.");
      }

      clearUserScopedIdentityCaches(payload.deletedUserId, "account-deleted");
      clearPreferencesForUser(payload.deletedUserId);
      await supabase.auth.signOut().catch(() => undefined);
      router.replace("/login?accountDeleted=1");
      router.refresh();
    } catch (error) {
      setDeleteError(error instanceof Error ? error.message : "Account deletion failed.");
      setDeleteSubmitting(false);
    }
  }

  const deletePhraseMatches =
    deleteChallenge !== null &&
    deleteConfirmation.trim().toLowerCase() ===
      deleteChallenge.confirmationPhrase.trim().toLowerCase();

  const shownSection = section ?? DEFAULT_SETTINGS_SECTION;
  const searchHits = searchSettings(query);
  const goalTimelineLabel = formatOptionLabel(INTAKE_GROUPS[0].options, intakePrefs.goalTimeline);
  const checkInLabel = formatOptionLabel(CHECK_IN_OPTIONS, intakePrefs.checkInPreference);
  const rowValues: Partial<Record<SettingsSectionId, React.ReactNode>> = {
    account: displayNameValue || undefined,
    targets: savedCalories ? `${savedCalories.toLocaleString("en-US")} kcal` : undefined,
    units: units === "metric" ? "Metric" : "Imperial",
    "coach-preferences": goalTimelineLabel,
    "check-ins": checkInLabel,
    help: `v${appVersion}`,
  };
  const groups = ["You", "Coach", "Data and help"] as const;

  function sectionHref(id: SettingsSectionId) {
    return `/app/settings?section=${id}`;
  }

  return (
    // relative: sr-only labels are absolutely positioned; without a positioned
    // ancestor inside the scrolling main they grew the document.
    <div className="relative px-4 pt-2 md:px-9 md:pt-8">
      {/* SHL-07: phones get a hub of grouped rows that each open their own
          section; from lg the list stays beside the open section. One client
          owns all state, so moving between sections never drops an edit. */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-10">
        <div className={cn("min-w-0 space-y-5", section && "hidden lg:block")}>
          <PageHeader title="Settings" />
          <label className="relative block">
            <span className="sr-only">Search settings</span>
            <Search aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" strokeWidth={2} />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search settings"
              className="h-12 w-full appearance-none rounded-full border border-hairline-strong bg-surface pl-11 pr-4 [&::-webkit-search-cancel-button]:appearance-none text-base text-ink placeholder:text-ink-subtle focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </label>

          {query.trim() ? (
            <section aria-label="Search results" className="min-w-0">
              {searchHits.length > 0 ? (
                <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
                  {searchHits.map((hit) => (
                    <NavRow
                      key={hit.label}
                      icon={SECTION_ICONS[hit.section]}
                      label={hit.label}
                      meta={settingsSection(hit.section).label}
                      href={sectionHref(hit.section)}
                      onClick={() => setQuery("")}
                    />
                  ))}
                </div>
              ) : (
                <p role="status" className="px-1.5 text-sm text-ink-muted">
                  No setting matches that. Try a word like weight, units or export.
                </p>
              )}
            </section>
          ) : (
            <>
              <Link
                href={sectionHref("account")}
                className="flex min-w-0 items-center gap-3.5 rounded-card border border-hairline bg-surface p-4 shadow-e2 transition-colors hover:bg-page lg:hidden"
              >
                <InitialsAvatar initials={initialsFor(displayNameValue, email)} size="lg" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-heading text-[20px] leading-tight text-ink">
                    {displayNameValue || "Your account"}
                  </span>
                  <span className="mt-0.5 block text-sm text-ink-muted [overflow-wrap:anywhere]">{email || "No email set"}</span>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-ink" strokeWidth={2} />
              </Link>
              {groups.map((group) => (
                <nav key={group} aria-label={group} className="min-w-0">
                  <h2 className="type-eyebrow mb-2 px-1.5 text-ink-muted">{group}</h2>
                  <div className="divide-y divide-hairline-soft overflow-hidden rounded-card border border-hairline bg-surface shadow-e2">
                    {SETTINGS_SECTIONS.filter((item) => item.group === group).map((item) => (
                      <NavRow
                        key={item.id}
                        icon={SECTION_ICONS[item.id]}
                        label={item.label}
                        value={rowValues[item.id]}
                        tag={item.id === "garmin" ? <SoonTag /> : undefined}
                        href={sectionHref(item.id)}
                        selected={item.id === shownSection}
                        aria-current={item.id === shownSection ? "page" : undefined}
                        className={item.id === "account" ? "hidden lg:flex" : undefined}
                      />
                    ))}
                    {group === "Data and help" && (
                      <NavRow icon={LogOut} label="Sign out" tone="danger" action onClick={requestSignOut} />
                    )}
                  </div>
                </nav>
              ))}
            </>
          )}
        </div>

        <div className={cn("min-w-0 pb-8", !section && "hidden lg:block")}>
          <Link
            href="/app/settings"
            className="-ml-2 mb-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-[15px] font-bold text-primary-700 hover:text-primary-800 lg:hidden"
          >
            <ChevronLeft aria-hidden="true" className="size-4" strokeWidth={2.4} />
            Settings
          </Link>
          <p className="type-eyebrow text-primary-700">{settingsSection(shownSection).group}</p>
          {/* Below lg the hub and its "Settings" h1 are hidden, so the section title is the page title. */}
          <h1 className="type-display mt-1 text-ink lg:hidden">{settingsSection(shownSection).label}</h1>
          <h2 className="type-display mt-1 hidden text-ink lg:block">{settingsSection(shownSection).label}</h2>
          {SECTION_SUBTITLES[shownSection] && (
            <p className="mt-1.5 text-[15px] leading-normal text-ink-muted">{SECTION_SUBTITLES[shownSection]}</p>
          )}
          <div className="mt-5 min-w-0 space-y-4">
            {shownSection === "account" && (
              <>
        <ListCard>
          <Row icon={User} label="Display name">
            {displayNameValue ? (
              <span className="text-[15px] font-semibold text-ink">{displayNameValue}</span>
            ) : (
              <span className="text-sm text-ink-muted">Not set</span>
            )}
          </Row>
          <Row icon={Mail} label="Email">
            {email ? (
              <span className="block min-w-0 truncate text-[15px] font-semibold text-ink">{email}</span>
            ) : (
              <span className="text-sm text-ink-muted">Not set</span>
            )}
          </Row>
        </ListCard>
        {isPreview && (
          <p className="mt-2 px-1 text-xs text-ink-muted">
            {newPreviewUser
              ? "This is a preview account. Sign in to manage your own account."
              : "This is the sample account. Sign in to manage your own account."}
          </p>
        )}
                <Card className="border-accent-200">
                  <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <Trash2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-accent-700" strokeWidth={2} />
                      <div className="min-w-0">
                        <p className="text-base font-bold text-accent-700">Delete account</p>
                        <p className="mt-1 text-sm leading-normal text-ink-muted">
                          Permanently removes your account, logs, preferences, coach history,
                          connected integrations, and private coach attachments.
                        </p>
                      </div>
                    </div>
                    <div className="flex max-w-56 flex-col items-end gap-2 text-right">
                      {isPreview && <Badge variant="neutral">Sign in required</Badge>}
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={openDeleteDialog}
                        disabled={isPreview}
                        className="ring-1 ring-inset ring-accent-200"
                      >
                        <Trash2 className="size-3.5" strokeWidth={2.4} />
                        Delete account
                      </Button>
                      {deleteError && !deleteDialogOpen && (
                        <p className="text-xs font-semibold leading-5 text-rose-700">{deleteError}</p>
                      )}
                    </div>
                  </div>
                </Card>
              </>
            )}

            {shownSection === "targets" && (
        <div className="space-y-4">
          {/* Confirmation moved off the button: a control labelled "Saved"
              misstates what pressing it does, and the badge is announced by
              its live region on both breakpoints. */}
          <div className="flex items-center justify-end md:min-h-11">
              <div className="flex items-center gap-2">
                <span aria-live="polite">
                  {savedHealth && (
                    <Badge dot variant="success">
                      Saved
                    </Badge>
                  )}
                </span>
                <Button
                  onClick={() => saveHealthProfile()}
                  loading={savingHealth}
                  className="hidden md:inline-flex"
                >
                  <Save className="size-3.5" strokeWidth={2.4} />
                  Save health profile
                </Button>
              </div>
          </div>
          {healthError && <InlineError message={healthError} />}

          <ListCard>
            <HealthProfileRow
              icon={User}
              label="Display name"
              detail="The name shown across Profile, Settings, and Coach."
            >
              <TextField
                label="Display name"
                hideLabel
                value={displayNameValue}
                onChange={(value) => {
                  setDisplayNameValue(value);
                  setSavedHealth(false);
                  setHealthError(null);
                }}
                placeholder="Your name"
              />
            </HealthProfileRow>
            <HealthProfileRow
              icon={Scale}
              label="Weight"
              detail="Used for energy targets and workout burn estimates."
            >
              {units === "metric" ? (
                <NumberField
                  label="Weight in kilograms"
                  hideLabel
                  suffix="kg"
                  blankZero
                  placeholder="Add your weight"
                  decimals={1}
                  value={lbToKg(profileInputs.weightLb)}
                  onChange={(value) => updateProfileInput("weightLb", kgToLb(value))}
                />
              ) : (
                <NumberField
                  label="Weight in pounds"
                  hideLabel
                  suffix="lb"
                  blankZero
                  placeholder="Add your weight"
                  decimals={1}
                  value={profileInputs.weightLb}
                  onChange={(value) => updateProfileInput("weightLb", value)}
                />
              )}
            </HealthProfileRow>
            <HealthProfileRow
              icon={Ruler}
              label="Height"
              detail="Used with weight, age, activity, and goal to calculate targets."
            >
              {units === "metric" ? (
                <NumberField
                  label="Height in centimeters"
                  hideLabel
                  suffix="cm"
                  blankZero
                  placeholder="Add your height"
                  value={inchesToCm(profileInputs.heightIn)}
                  onChange={(value) => updateProfileInput("heightIn", cmToInches(value))}
                />
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <NumberField
                    label="Feet"
                    suffix="ft"
                    value={splitHeightInches(profileInputs.heightIn).feet || 0}
                    onChange={(value) =>
                      updateProfileInput(
                        "heightIn",
                        Number(combineHeightParts(value, splitHeightInches(profileInputs.heightIn).inches))
                      )
                    }
                  />
                  <NumberField
                    label="Inches"
                    suffix="in"
                    value={Number(splitHeightInches(profileInputs.heightIn).inches)}
                    onChange={(value) =>
                      updateProfileInput(
                        "heightIn",
                        Number(combineHeightParts(splitHeightInches(profileInputs.heightIn).feet, value))
                      )
                    }
                  />
                </div>
              )}
            </HealthProfileRow>
            <HealthProfileRow
              icon={Target}
              label="Goal"
              detail="Primary body-composition direction for daily planning."
            >
              <SelectField
                label="Goal"
                hideLabel
                value={profileInputs.goal}
                onChange={(value) => updateGoal(value as Goal)}
                options={GOAL_SELECT_OPTIONS}
              />
            </HealthProfileRow>
            <HealthProfileRow
              icon={ShieldAlert}
              label="Restrictions"
              detail="Allergies or foods FuelWell should avoid in suggestions."
            >
              {/* Allergies are edited in one place, Units and food, and saved there at once. */}
              <p className="text-[15px] text-ink">
                {allergyRules.length > 0 ? allergyRules.join(", ") : "No allergies recorded"}
              </p>
              <Link
                href="/app/settings?section=units"
                className="mt-1 inline-flex min-h-11 items-center gap-1.5 text-[15px] font-bold text-primary-700 hover:text-primary-800"
              >
                Edit allergies in Units and food
                <ChevronRight aria-hidden="true" className="size-4" strokeWidth={2.4} />
              </Link>
            </HealthProfileRow>
            <HealthProfileRow
              icon={Activity}
              label="Activity level"
              detail="Baseline movement level before specific workouts are logged."
            >
              <SelectField
                label="Activity level"
                hideLabel
                value={profileInputs.activityLevel}
                onChange={(value) => updateProfileInput("activityLevel", value as ActivityLevel)}
                options={[
                  ["sedentary", "Mostly seated"],
                  ["light", "Light"],
                  ["moderate", "Moderate"],
                  ["active", "Active"],
                  ["very_active", "Very active"],
                ]}
              />
            </HealthProfileRow>
            <HealthProfileRow
              icon={Dumbbell}
              label="Equipment"
              detail="Available workout equipment saved with intake context."
            >
              <SelectField
                label="Available equipment"
                hideLabel
                value={intakePrefs.equipmentAccess}
                onChange={(value) => updateIntakePreference("equipmentAccess", value)}
                options={EQUIPMENT_ACCESS_OPTIONS.map((option) => [
                  option.value,
                  option.label,
                ])}
              />
            </HealthProfileRow>
            <HealthProfileRow
              icon={CalendarDays}
              label="Date of birth"
              detail="Age feeds the energy estimate."
            >
              <TextField
                label="Date of birth"
                hideLabel
                type="date"
                value={profileInputs.dateOfBirth}
                onChange={(value) => updateProfileInput("dateOfBirth", value)}
              />
            </HealthProfileRow>
            <HealthProfileRow
              icon={User}
              label="Gender"
              detail="Sets the base formula for your targets."
            >
              <SelectField
                label="Gender"
                hideLabel
                value={profileInputs.gender}
                onChange={(value) => updateProfileInput("gender", value as Gender)}
                options={[
                  ["male", "Male"],
                  ["female", "Female"],
                  ["other", "Other"],
                ]}
              />
            </HealthProfileRow>
            <HealthProfileRow
              icon={Salad}
              label="Diet"
              detail="Recipes and coach ideas respect this."
            >
              <SelectField
                label="Diet"
                hideLabel
                value={profileInputs.dietaryPreference}
                onChange={(value) => updateProfileInput("dietaryPreference", value)}
                options={FOOD_STYLE_OPTIONS}
              />
            </HealthProfileRow>
            <HealthProfileRow
              icon={Dumbbell}
              label="Training level"
              detail="Workout suggestions start from here."
            >
              <SelectField
                label="Training level"
                hideLabel
                value={profileInputs.experienceLevel}
                onChange={(value) => updateProfileInput("experienceLevel", value)}
                options={[
                  ["beginner", "Beginner"],
                  ["intermediate", "Intermediate"],
                  ["advanced", "Advanced"],
                ]}
              />
            </HealthProfileRow>
            <HealthProfileRow
              icon={ChefHat}
              label="Meals per day"
              detail="How the day's targets are split into meals."
            >
              <NumberField
                label="Meals per day"
                hideLabel
                value={profileInputs.mealsPerDay}
                onChange={(value) => updateProfileInput("mealsPerDay", value)}
              />
            </HealthProfileRow>
          </ListCard>

          <div className="flex items-start gap-3 px-1">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-700" strokeWidth={2} />
            <p className="min-w-0 text-sm leading-normal text-ink-muted">
              {!isPreview
                ? "Saving updates your targets and the profile Coach uses."
                : newPreviewUser
                  ? "This preview keeps your answers on this device only."
                  : "Sample mode. Saves stay on this device."}
            </p>
          </div>

          <Button
            size="lg"
            onClick={() => saveHealthProfile()}
            loading={savingHealth}
            className="w-full md:hidden"
          >
            <Save className="size-3.5" strokeWidth={2.4} />
            Save health profile
          </Button>
        </div>
            )}

            {shownSection === "units" && (
              <>
                <Card className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-[17px] font-bold text-ink">Units</p>
                    <p className="mt-0.5 text-sm text-ink-muted">Weight, height and portions. Saved as you change them.</p>
                  </div>
                  <div className="w-full sm:w-64">
                    <SegmentedField
                      label="Units"
                      value={units}
                      onChange={(value) => updateUnits(value as UnitSystem)}
                      options={[
                        ["metric", "Metric"],
                        ["imperial", "Imperial"],
                      ]}
                    />
                  </div>
                </Card>
                <Card>
                  <p className="text-[17px] font-bold text-ink">Food style</p>
                  <p className="mt-0.5 text-sm text-ink-muted">Recipes and coach ideas respect this.</p>
                  <div role="group" aria-label="Food style" className="mt-3 flex flex-wrap gap-2">
                    {FOOD_STYLE_OPTIONS.map(([value, label]) => (
                      <Chip
                        key={value}
                        selected={profileInputs.dietaryPreference === value}
                        disabled={savingFoodRules}
                        onClick={() => {
                          if (profileInputs.dietaryPreference !== value) {
                            void saveFoodRules(
                              { dietaryPreference: value },
                              `Food style set to ${label}.`,
                              { dietaryPreference: profileInputs.dietaryPreference },
                            );
                          }
                        }}
                      >
                        {label}
                      </Chip>
                    ))}
                  </div>
                </Card>
                <Card>
                  <p className="text-[17px] font-bold text-ink">Allergies</p>
                  <p className="mt-0.5 text-sm text-ink-muted">Treated as a hard rule in every suggestion.</p>
                  <div role="group" aria-label="Allergies" className="mt-3 flex flex-wrap gap-2">
                    {[
                      ...ALLERGY_CHIP_OPTIONS.filter((option) => option !== "None"),
                      ...allergyRules.filter(
                        (allergy) => !ALLERGY_CHIP_OPTIONS.some((option) => option.toLocaleLowerCase() === allergy.toLocaleLowerCase()),
                      ),
                    ].map((option) => (
                      <Chip
                        key={option}
                        selected={allergyRules.some(
                          (allergy) => allergy.toLocaleLowerCase() === option.toLocaleLowerCase(),
                        )}
                        disabled={savingFoodRules}
                        onClick={() => toggleFoodAllergy(option)}
                      >
                        {option}
                      </Chip>
                    ))}
                  </div>
                  <form
                    className="mt-3 flex flex-wrap items-end gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      const added = normalizeAllergies(parseCommaList(otherAllergy));
                      if (added.length === 0) return;
                      const current = allergyRules;
                      const next = normalizeAllergies([...current, ...added]);
                      setOtherAllergy("");
                      if (next.length === current.length) return;
                      void saveFoodRules(
                        { allergies: next.join(", ") },
                        `${added.join(", ")} added. Every suggestion avoids it now.`,
                        { allergies: current.join(", ") },
                      );
                    }}
                  >
                    <div className="min-w-0 flex-1 basis-56">
                      <TextField
                        label="Other allergies or foods to avoid"
                        value={otherAllergy}
                        onChange={setOtherAllergy}
                        placeholder="Add others, separated by commas"
                      />
                    </div>
                    <Button type="submit" variant="secondary" disabled={savingFoodRules || otherAllergy.trim() === ""}>
                      Add
                    </Button>
                  </form>
                </Card>
                {foodRulesError && <InlineError message={foodRulesError} />}
                {foodRulesNotice && !foodRulesError && (
                  <p role="status" className="text-sm leading-normal text-ink-muted">{foodRulesNotice}</p>
                )}
              </>
            )}

            {shownSection === "coach-preferences" && (
        <Card className="space-y-4">
          <div className="flex items-center justify-end md:min-h-11">
              <div className="flex items-center gap-2">
                <span aria-live="polite">
                  {savedIntake && (
                    <Badge dot variant="success">
                      Saved
                    </Badge>
                  )}
                </span>
                <Button
                  onClick={saveIntakePreferences}
                  loading={savingIntake}
                  className="hidden md:inline-flex"
                >
                  <Save className="size-3.5" strokeWidth={2.4} />
                  Save changes
                </Button>
              </div>
          </div>
          {intakeError && <InlineError message={intakeError} />}
          <MintBlock className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="min-w-0 text-sm leading-normal text-neutral-600">
              Re-run the full intake when you want the guided setup flow to rebuild these answers from scratch.
            </p>
            <Link
              href="/app/onboarding"
              className={cn(
                buttonBaseStyles,
                buttonVariantStyles.secondary,
                buttonSizeStyles.sm,
                "shrink-0 self-start sm:self-center"
              )}
            >
              Retake the setup quiz
            </Link>
          </MintBlock>
          <div className="grid gap-3 lg:grid-cols-2">
            {INTAKE_GROUPS.map((group) => (
              <IntakePreferenceGroup
                key={group.key}
                group={
                  group.key === "nutritionAggressiveness"
                    ? {
                        ...group,
                        options: intensityOptionsForGoal(profileInputs.goal).map((option) => ({
                          value: option.value,
                          label: option.shortLabel,
                        })),
                      }
                    : group
                }
                value={intakePrefs[group.key]}
                onChange={(value) => updateIntakePreference(group.key, value)}
              />
            ))}
          </div>

          <Button
            size="lg"
            onClick={saveIntakePreferences}
            loading={savingIntake}
            className="w-full md:hidden"
          >
            <Save className="size-3.5" strokeWidth={2.4} />
            Save changes
          </Button>
        </Card>
            )}

            {shownSection === "check-ins" && (
        <ActionCard
          icon={Bell}
          title="Coach nudge preference"
          detail={`Current cadence: ${formatOptionLabel(CHECK_IN_OPTIONS, intakePrefs.checkInPreference)}. This saves preference context only.`}
        >
          <Badge dot variant={savedIntake ? "success" : "neutral"}>
            {savedIntake ? "Saved" : "Editable"}
          </Badge>
        </ActionCard>
            )}

            {shownSection === "coach-activity" && <CoachActivity />}

            {shownSection === "garmin" && (
        <Card className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="flex min-w-0 items-start gap-3">
              <Watch aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-primary-700" strokeWidth={2} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="type-card-title text-ink">Garmin Connect</h2>
                  <Badge size="sm" variant="neutral">
                    Coming soon
                  </Badge>
                </div>
                <p className="mt-1 text-sm leading-normal text-ink-muted">
                  Top priority for active calories, steps, sleep, recovery, and planned workouts.
                </p>
              </div>
            </div>
            <Badge
              dot
              variant={
                integrationSummary.status === "connected" ||
                integrationSummary.status === "preview_sample"
                  ? "success"
                  : "neutral"
              }
            >
              {integrationSummary.status === "preview_sample"
                ? "Preview sample"
                : integrationSummary.status === "connected"
                  ? "Connected"
                  : "Disconnected"}
            </Badge>
          </div>
          <div className="rounded-inner bg-page p-4">
            <p className="text-sm leading-normal text-ink-muted">
              {integrationSummary.note ??
                "Connect Garmin to bring goal context into meal guidance. Nutrition remains saved in FuelWell."}
            </p>
            {/* Three grouped readings instead of one dot-separated sentence:
                each keeps its unit noun beside the figure ("430 active calories")
                so the value is never a bare number stranded from what it measures. */}
            {integrationSummary.activeCalories !== undefined && (
              <dl className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
                <IntegrationStat
                  label="Energy"
                  value={integrationSummary.activeCalories?.toLocaleString() ?? "—"}
                  unit="active calories"
                />
                <IntegrationStat
                  label="Movement"
                  value={integrationSummary.steps?.toLocaleString() ?? "—"}
                  unit="steps"
                />
                <IntegrationStat label="Recovery" value={integrationSummary.recoveryLabel ?? "—"} />
              </dl>
            )}
          </div>
          {(isPreview || integrationSummary.status === "preview_sample") && (
            <div className="flex flex-wrap gap-2">
              {isPreview && integrationSummary.status !== "preview_sample" && (
                <Button variant="secondary" size="sm" onClick={enablePreviewGarminSummary}>
                  Use preview sample
                </Button>
              )}
              {integrationSummary.status === "preview_sample" && (
                <Button variant="secondary" size="sm" onClick={disconnectIntegrationSummary}>
                  Clear preview sample
                </Button>
              )}
            </div>
          )}
        </Card>
            )}

            {shownSection === "data" && (
              <div className="grid gap-4">
          <div id="data" className="min-w-0 scroll-mt-24">
            <ActionCard icon={Download} title="Export your data" detail="Download your logs and preferences as a file.">
              <div className="flex max-w-56 flex-col items-end gap-2 text-right">
                <Badge variant={isPreview ? "neutral" : exportMessage ? "success" : "info"}>
                  {isPreview ? "Sign in required" : "JSON download"}
                </Badge>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleExportData}
                  loading={exportingData}
                  disabled={isPreview}
                >
                  Export data
                </Button>
                {exportMessage && (
                  <p className="text-xs font-semibold leading-5 text-primary-800">{exportMessage}</p>
                )}
                {exportError && (
                  <p className="text-xs font-semibold leading-5 text-rose-700">{exportError}</p>
                )}
              </div>
            </ActionCard>
          </div>
          <div id="privacy" className="min-w-0 scroll-mt-24">
            <ActionCard icon={Shield} title="Privacy controls" detail="Review what Coach can remember, what files are attached, and what data is used for guidance.">
              <Badge variant="neutral">Coming soon</Badge>
            </ActionCard>
          </div>
          <div id="subscription" className="min-w-0 scroll-mt-24">
            <ActionCard icon={CreditCard} title="Plan and billing" detail="Manage your FuelWell plan, invoices, and subscription status.">
              <Badge variant="neutral">Coming soon</Badge>
            </ActionCard>
          </div>
              </div>
            )}

            {shownSection === "help" && (
              <>
        <ActionCard icon={HelpCircle} title="Get help" detail="Troubleshoot account, Coach, logging, privacy, or access problems and prepare a useful issue report.">
          <Link
            href="/support"
            className={cn(buttonBaseStyles, buttonVariantStyles.secondary, buttonSizeStyles.md)}
          >
            Open support
          </Link>
        </ActionCard>
        <ListCard>
          <Row icon={Info} label="App">
            <span className="text-[15px] font-semibold text-ink">
              FuelWell — AI Nutrition Coach
            </span>
          </Row>
          <Row icon={Info} label="Version">
            <span className="type-figure text-[19px] text-ink">{appVersion}</span>
          </Row>
        </ListCard>
              </>
            )}
          </div>
        </div>
      </div>

      {signOutSheet}
      {undoToast}

      <Sheet
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          if (deleteSubmitting) return;
          setDeleteDialogOpen(open);
          if (!open) {
            setDeleteConfirmation("");
            setDeleteChallenge(null);
            setDeletePreparing(false);
            setDeleteSubmitting(false);
            setDeleteError(null);
          }
        }}
        eyebrow={<span className="text-accent-700">Cannot be undone</span>}
        title="Delete your account?"
        closeLabel="Close delete account"
        actions={
          <>
            <Button
              size="lg"
              onClick={confirmDeleteAccount}
              loading={deleteSubmitting}
              disabled={deletePreparing || !deletePhraseMatches}
              className={dangerFillClass}
            >
              {!deleteSubmitting && <Trash2 className="size-4" strokeWidth={2.4} aria-hidden="true" />}
              Permanently delete
            </Button>
            <Button size="lg" variant="secondary" onClick={() => setDeleteDialogOpen(false)} disabled={deleteSubmitting}>
              Keep my account
            </Button>
          </>
        }
      >
        {/* SHL-14: what is lost, the phrase to type and how long it works.
            The server challenge lasts 10 minutes (DELETE_CONFIRM_TTL_MS). */}
        <ul className="space-y-2" aria-label="What is deleted">
          {DELETE_LOSSES.map((loss) => (
            <li key={loss} className="flex items-start gap-2.5 text-[15px] leading-snug text-ink">
              <X aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-accent-700" strokeWidth={2.6} />
              {loss}
            </li>
          ))}
        </ul>
        <div className="mt-5 space-y-2.5">
          <p id="delete-phrase-label" className="text-[13px] font-semibold text-ink">Type this to confirm</p>
          <p
            aria-labelledby="delete-phrase-label"
            className="rounded-[14px] border border-accent-200 bg-surface px-4 py-3 text-[15px] font-bold break-words text-accent-700"
          >
            {deleteChallenge?.confirmationPhrase ?? "Preparing the phrase…"}
          </p>
          <TextField
            label="Delete confirmation phrase"
            hideLabel
            value={deleteConfirmation}
            onChange={setDeleteConfirmation}
            placeholder="Type the phrase exactly"
            disabled={deletePreparing || deleteSubmitting || !deleteChallenge}
          />
          <p className="text-[13px] text-ink-muted">This phrase works for 10 minutes.</p>
          {deleteError && <InlineError message={deleteError} />}
        </div>
      </Sheet>

      <Sheet
        open={goalConfirmation !== null}
        onOpenChange={(open) => {
          if (!open && !savingHealth) cancelGoalChange();
        }}
        eyebrow={<span className="text-accent-700">Needs your confirmation</span>}
        title="Confirm target change"
        description="Saving this health profile changes your daily targets. Nothing is saved until you confirm."
        closeLabel="Close confirm target change"
        finalFocus={confirmOpener}
        actions={
          <>
            <Button
              size="lg"
              onClick={() => goalConfirmation && saveHealthProfile(goalConfirmation)}
              loading={savingHealth}
            >
              Confirm change
            </Button>
            <Button size="lg" variant="secondary" onClick={() => cancelGoalChange()} disabled={savingHealth}>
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
                <span className="text-[15px] font-semibold text-ink">{value}</span>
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

function IntegrationStat({
  label,
  value,
  unit,
}: {
  label: string;
  value: string;
  /** Unit noun kept in the same line of text as the figure. */
  unit?: string;
}) {
  return (
    <div className="min-w-0 rounded-inner border border-hairline bg-surface px-3 py-2.5">
      <dt className="truncate text-xs font-semibold text-ink-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-ink">
        <span className="type-figure text-[19px]">{value}</span>
        {unit ? (
          <>
            {" "}
            <span className="text-sm text-ink-muted">{unit}</span>
          </>
        ) : null}
      </dd>
    </div>
  );
}

function InlineError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="flex gap-3 rounded-inner border border-rose-100 bg-rose-50 px-4 py-3"
    >
      <ShieldAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-rose-700" strokeWidth={2} />
      <span className="min-w-0 text-sm leading-normal text-rose-700">{message}</span>
    </p>
  );
}

function formatOptionLabel(options: Array<{ value: string; label: string }>, value: string) {
  return options.find((option) => option.value === value)?.label ?? value;
}

function HealthProfileRow({
  icon: Icon,
  label,
  detail,
  children,
}: {
  icon: LucideIcon;
  label: string;
  detail: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-3 px-4 py-3.5 md:grid-cols-[minmax(0,1fr)_minmax(15rem,22rem)] md:items-center">
      <div className="flex min-w-0 items-start gap-2.5">
        <Icon aria-hidden="true" className="mt-px size-5 shrink-0 text-primary-700" strokeWidth={2} />
        <div className="min-w-0">
          <p className="text-[15px] font-semibold leading-snug text-ink">{label}</p>
          <p className="mt-0.5 text-xs leading-normal text-ink-muted">{detail}</p>
        </div>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function IntakePreferenceGroup({
  group,
  value,
  onChange,
}: {
  group: (typeof INTAKE_GROUPS)[number];
  value: string;
  onChange: (value: string) => void;
}) {
  const Icon = group.icon;

  return (
    <div className="flex h-full flex-col rounded-inner bg-page p-4">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Icon aria-hidden="true" className="size-5 shrink-0 text-primary-700" strokeWidth={2} />
          <p className="min-w-0 text-[15px] font-semibold text-ink">{group.label}</p>
        </div>
        {/* The chosen option is repeated as text so the card is readable
            without decoding which pill is filled. */}
        <p className="hidden min-w-0 shrink truncate text-xs font-semibold text-ink-muted sm:block">
          {formatOptionLabel(group.options, value)}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {group.options.map((option) => (
          <Chip
            key={option.value}
            onClick={() => onChange(option.value)}
            selected={value === option.value}
          >
            {option.label}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/**
 * A real toggle rather than two independently styled buttons: one thumb slides
 * between equal-width slots, so the change of state is a movement the eye can
 * follow instead of two simultaneous repaints. Slots are `flex-1 basis-0` so
 * the thumb's `translateX(index * 100%)` always lands exactly on a slot.
 */
function SegmentedField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
}) {
  const activeIndex = Math.max(
    options.findIndex(([optionValue]) => optionValue === value),
    0
  );

  return (
    <fieldset
      aria-label={label}
      className="relative flex w-full max-w-xs rounded-full bg-track p-1"
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 left-1 rounded-full bg-surface shadow-segment transition-transform duration-300 ease-out-soft"
        style={{
          width: `calc((100% - 0.5rem) / ${options.length})`,
          transform: `translateX(${activeIndex * 100}%)`,
        }}
      />
      {options.map(([optionValue, optionLabel]) => {
        const selected = value === optionValue;
        return (
          <button
            key={optionValue}
            type="button"
            onClick={() => onChange(optionValue)}
            className={cn(
              "fw-press relative z-10 min-h-11 flex-1 basis-0 rounded-full px-4 py-2 text-[13px] font-bold transition-colors duration-200 ease-out-soft md:min-h-9",
              selected ? "text-primary-950" : "text-ink-muted hover:text-ink"
            )}
            aria-pressed={selected}
          >
            {optionLabel}
          </button>
        );
      })}
    </fieldset>
  );
}

const fieldLabelClass = "block text-[13px] font-semibold text-ink";
const fieldShellClass =
  "w-full rounded-full bg-surface px-4 text-base text-ink ring-1 ring-inset ring-hairline-strong transition-shadow duration-150 ease-out-soft";

function TextField({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  hideLabel = false,
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  hideLabel?: boolean;
  disabled?: boolean;
}) {
  return (
    <label className="block min-w-0">
      <span className={cn(fieldLabelClass, hideLabel && "sr-only")}>{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className={cn(
          fieldShellClass,
          "h-12 min-w-0 outline-none placeholder:text-ink-subtle focus-visible:ring-2 focus-visible:ring-primary-500 disabled:opacity-50",
          !hideLabel && "mt-1.5"
        )}
      />
    </label>
  );
}

function NumberField({
  label,
  value,
  onChange,
  suffix,
  hideLabel = false,
  blankZero = false,
  placeholder,
  decimals,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
  hideLabel?: boolean;
  /** 0 means "not set": the field shows empty with its placeholder. */
  blankZero?: boolean;
  placeholder?: string;
  /** Shown with this many decimals ("82.0") when not being typed in. */
  decimals?: number;
}) {
  // What the member is typing, kept as typed so "82." or "82.0" is not reformatted mid-edit.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = blankZero && !(value > 0) ? "" : decimals === undefined ? value : value.toFixed(decimals);
  return (
    <label className="block min-w-0">
      <span className={cn(fieldLabelClass, hideLabel && "sr-only")}>{label}</span>
      <div
        className={cn(
          fieldShellClass,
          "flex h-12 items-center gap-2 focus-within:ring-2 focus-within:ring-primary-500",
          !hideLabel && "mt-1.5"
        )}
      >
        <input
          type="number"
          min={0}
          step={decimals === undefined ? undefined : "any"}
          value={draft ?? shown}
          placeholder={placeholder}
          onFocus={() => setDraft(String(shown))}
          onBlur={() => setDraft(null)}
          onChange={(event) => {
            setDraft(event.target.value);
            onChange(Number(event.target.value));
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-base text-ink outline-none"
        />
        {suffix && <span className="shrink-0 text-[13px] font-semibold text-ink-muted">{suffix}</span>}
      </div>
    </label>
  );
}

function SelectField({
  label,
  value,
  onChange,
  options,
  hideLabel = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<[string, string]>;
  hideLabel?: boolean;
}) {
  return (
    <div className="min-w-0">
      {!hideLabel && <span className={fieldLabelClass}>{label}</span>}
      <FacetChoices
        mode="single"
        label={label}
        choices={options.map(([optionValue, optionLabel]) => ({ value: optionValue, label: optionLabel }))}
        selected={value ? [value] : []}
        // A choice cannot be cleared: tapping the chosen chip again keeps it.
        onChange={(next) => {
          if (next[0]) onChange(next[0]);
        }}
        className={cn(!hideLabel && "mt-1.5")}
      />
    </div>
  );
}

function ActionCard({
  icon: Icon,
  title,
  detail,
  children,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  children: React.ReactNode;
}) {
  return (
    <Card padding="sm" className="h-full">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-56 items-start gap-2.5">
          <Icon aria-hidden="true" className="mt-px size-5 shrink-0 text-primary-700" strokeWidth={2} />
          <div className="min-w-0">
            <p className="text-[15px] font-semibold leading-snug text-ink">{title}</p>
            <p className="mt-1 text-sm leading-normal text-ink-muted">{detail}</p>
          </div>
        </div>
        <div className="shrink-0">{children}</div>
      </div>
    </Card>
  );
}

function Row({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 px-4 py-3">
      <div className="flex shrink-0 items-center gap-2.5">
        <Icon aria-hidden="true" className="size-5 text-primary-700" strokeWidth={2} />
        <span className="text-sm text-ink-muted">{label}</span>
      </div>
      <div className="min-w-0 text-right">{children}</div>
    </div>
  );
}
