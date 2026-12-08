/** One label per goal, the words setup uses, on every screen that names the goal. */
export const GOAL_LABELS = {
  lose: "Lose weight",
  maintain: "Maintain",
  gain: "Gain weight",
} as const;

export type GoalKey = keyof typeof GOAL_LABELS;

export function goalLabel(goal: string | null | undefined): string | null {
  if (!goal) return null;
  return GOAL_LABELS[goal as GoalKey] ?? null;
}

export const GOAL_SELECT_OPTIONS: Array<[GoalKey, string]> = (Object.keys(GOAL_LABELS) as GoalKey[]).map((key) => [key, GOAL_LABELS[key]]);
