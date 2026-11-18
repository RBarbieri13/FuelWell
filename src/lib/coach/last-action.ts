import type { CoachMutation, ToolContext } from "./types";

/**
 * Undo support: every write tool records the inverse mutations of what it
 * just did. undo_last_action pops and replays them within a 5-minute window.
 * In-memory per server instance — matches the session-scoped undo promise in
 * the chat UI ("Undo" on a card you just created).
 */

const WINDOW_MS = 5 * 60 * 1000;

type LastAction = { label: string; inverse: CoachMutation[]; at: number };

const lastByUser = new Map<string, LastAction>();

export function recordAction(ctx: ToolContext, label: string, inverse: CoachMutation[]) {
  const publish = () => { lastByUser.set(ctx.userId, { label, inverse, at: Date.now() }); };
  if (ctx.onSave) ctx.onSave(publish);
  else publish();
}

export function peekLastAction(userId: string): LastAction | null {
  const entry = lastByUser.get(userId);
  if (!entry) return null;
  if (Date.now() - entry.at > WINDOW_MS) {
    lastByUser.delete(userId);
    return null;
  }
  return entry;
}

export function popLastAction(userId: string): LastAction | null {
  const entry = peekLastAction(userId);
  lastByUser.delete(userId);
  return entry;
}
