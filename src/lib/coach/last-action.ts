import type { CoachMutation, ToolContext } from "./types";

/** The transaction persists this inverse with its authorized mutation. */
export function recordAction(ctx: ToolContext, label: string, inverse: CoachMutation[]) {
  ctx.pendingUndo = { label, inverse, at: Date.now() };
}
