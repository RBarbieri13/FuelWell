/**
 * A failed action commit rolls back its own audit row, so this is the only
 * server-side record of why. It carries identifiers and an error class only:
 * never the tool input, the chat text or the database message.
 */
export function logCoachActionFailure(failure: { traceId: string; attemptId: string; tool: string; error: unknown }): void {
  const { error } = failure;
  const code = typeof (error as { code?: unknown })?.code === "string" ? (error as { code: string }).code : "";
  const errorClass = /^[0-9A-Z]{5}$/.test(code)
    ? `sqlstate_${code}`
    : error instanceof Error && /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : "UnknownError";
  console.error("coach action commit failed", {
    traceId: failure.traceId,
    attemptId: failure.attemptId,
    tool: failure.tool,
    errorClass,
  });
}
