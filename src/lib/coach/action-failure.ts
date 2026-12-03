/**
 * A failed action commit rolls back its own audit row, so this is the only
 * server-side record of why. It carries identifiers and an error class only:
 * never the tool input, the chat text or the database message.
 */
type CoachActionFailure = { traceId: string; attemptId: string; tool: string; error: unknown };

function logSanitized(event: string, failure: CoachActionFailure): void {
  const { error } = failure;
  const code = typeof (error as { code?: unknown })?.code === "string" ? (error as { code: string }).code : "";
  const errorClass = /^[0-9A-Z]{5}$/.test(code)
    ? `sqlstate_${code}`
    : error instanceof Error && /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : "UnknownError";
  console.error(event, {
    traceId: failure.traceId,
    attemptId: failure.attemptId,
    tool: failure.tool,
    errorClass,
  });
}

export function logCoachActionFailure(failure: CoachActionFailure): void {
  logSanitized("coach action commit failed", failure);
}

/** The action itself was saved by an earlier attempt; only its replay trace row is missing. */
export function logCoachReplayAuditFailure(failure: CoachActionFailure): void {
  logSanitized("coach replay audit failed", failure);
}
