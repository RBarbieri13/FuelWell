import type { z } from "zod";
import type {
  MacroTargets,
  MacroTotals,
  MealRecord,
} from "@/lib/fuelwell-data";
import type {
  DailyGoalContext,
  GoalPlan,
  IntegrationDailySummary,
} from "@/lib/goal-context";

/**
 * Coach agentic core types.
 *
 * Signed-in turns load the account’s day from server repositories. Preview
 * turns use a sample day from the browser. Tools return explicit mutations.
 */

// ---------------------------------------------------------------------------
// Day-state snapshot sent by the client with every turn
// ---------------------------------------------------------------------------

export type WorkoutEntry = {
  id: string;
  name: string;
  category: string;
  durationMin: number;
  loggedAt: string;
  calories?: number;
  distanceMiles?: number;
  met?: number;
  source?: "coach" | "database" | "manual_activity" | "manual_edit";
  exercises?: Array<{ name: string; sets?: number; reps?: number; weightKg?: number }>;
  notes?: string;
};

export type GroceryItem = {
  id: string;
  name: string;
  checked: boolean;
  quantity?: string;
  /** Already in the kitchen: on the list but not to buy (PLN-11). */
  have?: boolean;
};

export type BodyLogEntry = { date: string; weightKg?: number; mood?: number; waterMl?: number };

export type CoachDaySnapshot = {
  // Loaded only by the signed-in repository. Preview input strips this field.
  onboardingProfile?: import("./knowledge").CoachProfileKnowledgeInput;
  date: string;
  meals: MealRecord[];
  totals: MacroTotals;
  targets: MacroTargets;
  workouts: WorkoutEntry[];
  grocery: GroceryItem[];
  bodyLog: BodyLogEntry[];
  preferences: {
    diets: string[];
    allergies: string[];
    likes: string[];
    dislikes: string[];
    units?: "metric" | "imperial";
  };
  profile: {
    displayName?: string;
    goal?: string;
    activityLevel?: string;
    dietaryPreference?: string;
    weightKg?: number;
    heightCm?: number;
  };
  goalPlan?: GoalPlan;
  integration?: IntegrationDailySummary;
  goalContext?: DailyGoalContext;
};

// ---------------------------------------------------------------------------
// Mutations: how a server-side tool asks the client to change app state
// ---------------------------------------------------------------------------

export type CoachMutation =
  | { kind: "add_meal"; meal: MealRecord }
  | { kind: "update_meal"; mealId: string; meal: MealRecord }
  | { kind: "remove_meal"; mealId: string }
  | { kind: "add_workout"; workout: WorkoutEntry }
  | { kind: "remove_workout"; workoutId: string }
  | { kind: "set_grocery"; items: GroceryItem[] }
  | { kind: "add_body_log"; entry: BodyLogEntry }
  | { kind: "set_preferences"; patch: Partial<CoachDaySnapshot["preferences"]> }
  | { kind: "set_goal_plan"; plan: GoalPlan }
  | { kind: "set_integration_summary"; summary: IntegrationDailySummary };

// ---------------------------------------------------------------------------
// Artifacts: what the chat renders inline for a tool call
// ---------------------------------------------------------------------------

/** Every artifact gets a stable id so later turns can reference/revise it. */
export type ArtifactBase = { id: string; type: string };

// The concrete artifact union is assembled in artifacts.ts (Section B/C grow
// it). Keep the transport type open here; renderers narrow on `type`.
export type ArtifactSpec = ArtifactBase & Record<string, unknown>;

// ---------------------------------------------------------------------------
// Tool definitions
// ---------------------------------------------------------------------------

export type ToolRunResult = {
  /** Compact JSON the model sees as the tool result. */
  modelResult: unknown;
  /** Inline card the chat renders. Omit for pure-context tools. */
  artifact?: ArtifactSpec;
  /** State change the client must apply. Omit for read-only tools. */
  mutations?: CoachMutation[];
  /** True once the action is committed to the store. */
  persisted: boolean;
};

export type SavedCoachUndo = { id: string; label: string; inverse: CoachMutation };

export type ToolContext = {
  workoutDraft?: import("./tools/workout-tools").WorkoutDraft;
  pendingUndo?: { label: string; inverse: CoachMutation[]; at: number };
  savedUndo?: SavedCoachUndo | null;
  /** Set by the route from the request itself; absent means nothing was observed. */
  turn?: import("./meal-macro-source").CoachTurnFacts;
  /** Absent reads no past days. */
  history?: import("./history").CoachHistorySource;
  snapshot: CoachDaySnapshot;
  userId: string;
  isPreview: boolean;
  /** In-turn draft: later tools in the same turn see earlier tools' writes. */
  applyMutation: (m: CoachMutation) => void;
  newArtifactId: () => string;
  onSave?: (publish: () => void) => void;
};

export type CoachToolDef<S extends z.ZodTypeAny = z.ZodTypeAny> = {
  name: string;
  description: string;
  schema: S;
  /**
   * Destructive tools (delete_meal, clear lists) require an explicit user
   * "yes" turn before firing — enforced in the route, not by the model.
   */
  destructive?: boolean;
  /**
   * The input the confirm card carries and the user's tap sends back, when the server
   * has to add a fact of its own to it. It is signed into the card.
   */
  confirmationInput?: (input: z.infer<S>, ctx: ToolContext) => z.infer<S>;
  /** The persisted record(s) whose state the user is approving. */
  // A refusal is a user-safe sentence the model may repeat; null means there is nothing to confirm.
  confirmationTarget?: (input: z.infer<S>, ctx: ToolContext) => { state: unknown; label: string } | { refusal: string } | null;
  run: (input: z.infer<S>, ctx: ToolContext) => Promise<ToolRunResult> | ToolRunResult;
};

// ---------------------------------------------------------------------------
// SSE protocol for /api/coach/turn
// ---------------------------------------------------------------------------

/**
 * Display-only facts about what a confirm card changes. Never signed and never sent back:
 * the card returns `input` and `token` unchanged.
 */
export type CoachConfirmSubject = {
  kind: "meal" | "workout";
  name: string;
  slot?: string;
  before?: { calories: number; protein: number; carbs: number; fat: number };
};

export type CoachSseEvent =
  | { type: "text_delta"; text: string }
  | { type: "tool_start"; name: string; toolUseId: string }
  | { type: "artifact"; artifact: ArtifactSpec; toolName: string }
  | { type: "mutation"; mutations: CoachMutation[] }
  | { type: "confirm_required"; toolName: string; input: unknown; prompt: string; token: string; subject?: CoachConfirmSubject }
  | {
      type: "turn_done";
      usage: { inputTokens: number; outputTokens: number; costUsdCents: number; model: string };
      conversationId?: string;
    }
  | { type: "error"; message: string };

export type CoachTurnMessage = {
  role: "user" | "assistant";
  content: string;
  attachments?: CoachAttachment[];
  /** Assistant turns may carry the artifacts they produced (for replay). */
  artifacts?: ArtifactSpec[];
};

export const coachImageTypes = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export const coachTextTypes = ["text/plain", "text/markdown", "text/csv", "text/html", "application/json", "message/rfc822"] as const;
export const MAX_COACH_ATTACHMENT_BYTES = 10 * 1024 * 1024;

export type CoachAttachment = {
  id: string;
  name: string;
  mediaType: string;
  size: number;
  kind: "image" | "pdf" | "text";
  data?: string;
  text?: string;
};

export type CoachCardToolRequest = { name: string; input: unknown; token?: string; mode?: "propose" | "cancel" };

export type CoachTurnRequest = {
  conversationId?: string;
  messages: CoachTurnMessage[];
  snapshot?: CoachDaySnapshot;
  /** Set when the user explicitly confirmed a pending destructive action. */
  confirmedTool?: CoachCardToolRequest;
  /** Sample mode only: the workout plans already shown in this chat, so a card's Start can find its plan. */
  sampleWorkoutPlans?: SampleWorkoutPlan[];
};

export type SampleWorkoutPlan = {
  planId: string;
  focus: string;
  durationMin: number;
  exercises: Array<{ name: string; sets: number; reps: number; restSec: number }>;
  title?: string;
};
