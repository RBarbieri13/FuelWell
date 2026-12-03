# Lane 3 checklist: Coach core

Checklist text is verbatim from the 2026-11-20 board export. It carries no claim about whether an item is done.

## DAT-02 | Build signed-in Coach context from authoritative server data (P1)

Where to start looking (pointers only, not evidence): `src/app/api/coach/turn/route.ts`, `src/lib/coach/server-snapshot.ts`, `tests/unit/coach-server-snapshot.test.ts`

- `DAT-02.01` [implementation] For signed-in turns, load the minimum authoritative context on the server and explicitly merge allowed transient input.
- `DAT-02.02` [implementation] Define a complete bounded snapshot schema for preview and any client hints, including totals consistency and attachment limits.
- `DAT-02.03` [implementation] Track provenance and avoid persisting unknown or stale facts as verified history.
- `DAT-02.04` [acceptance] Server context reflects actual account records when the browser sends contradictory data
- `DAT-02.05` [acceptance] malformed snapshots fail safely
- `DAT-02.06` [acceptance] two profiles produce distinct context based on their real records.
- `DAT-02.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-03 | Make multi-step saves atomic and acknowledge committed results (P1)

Where to start looking (pointers only, not evidence): `src/lib/coach/client-store.ts`, `src/lib/log-transaction.ts`, `tests/database/log-transactions.sql`, `tests/unit/coach-turn-confirmation.test.ts`

- `DAT-03.01` [implementation] Move multi-row invariants into transactional RPCs, add optimistic concurrency/version checks, and define a single authoritative persistence owner per mutation.
- `DAT-03.02` [implementation] Stream provisional UI separately from committed acknowledgments.
- `DAT-03.03` [implementation] Make durable failure visible and retryable with idempotency keys.
- `DAT-03.04` [acceptance] Injected failures between writes preserve the previous valid state
- `DAT-03.05` [acceptance] two concurrent edits have a defined conflict outcome
- `DAT-03.06` [acceptance] final success is emitted only after the committed result is known.
- `DAT-03.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-05 | Make Coach audit records append only and tamper resistant (P1)

Where to start looking (pointers only, not evidence): `src/app/api/coach/audit/route.ts`, `src/lib/coach/persistence.ts`, `supabase/migrations/20261120000100_goal_target_policy.sql`, `tests/database/coach-confirmations.sql`

- `SEC-05.01` [implementation] Use append-only server-controlled writes, owner-readable views or policies, and a documented retention model.
- `SEC-05.02` [implementation] Restrict update/delete privileges and provide any legally or product-required deletion through an intentional authorized workflow rather than arbitrary row editing.
- `SEC-05.03` [acceptance] Normal users can read their own permitted activity but cannot rewrite it
- `SEC-05.04` [acceptance] audit events have actor, action, outcome, correlation ID, and timestamp
- `SEC-05.05` [acceptance] tampering attempts fail in staging.
- `SEC-05.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-07 | Enforce server-bound confirmation for destructive Coach actions (P1)

Where to start looking (pointers only, not evidence): `src/app/api/coach/turn/route.ts`, `src/lib/coach/confirmation.ts`, `tests/database/coach-confirmations.sql`, `tests/unit/coach-confirmation-scope.test.ts`

- `SEC-07.01` [implementation] Represent high-impact pending actions on the server, bind them to authenticated user, conversation, exact arguments and expiry, and require a single-use token on confirmation.
- `SEC-07.02` [implementation] Separate ordinary card actions from confirmed destructive actions.
- `SEC-07.03` [implementation] Continue to enforce ownership through repositories and RLS.
- `SEC-07.04` [acceptance] Missing, foreign, expired, replayed, or altered confirmation tokens cannot mutate state
- `SEC-07.05` [acceptance] one valid approval executes exactly once and leaves a durable outcome.
- `SEC-07.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-09 | Isolate Coach chat caches across browser accounts (P1)

Where to start looking (pointers only, not evidence): `src/lib/coach/client-store.ts`, `tests/coach.spec.ts`, `tests/unit/coach-client-store.test.ts`

- `SEC-09.01` [implementation] Scope caches by authenticated user and by preview session, make an empty authenticated history authoritative, clear sensitive in-memory state on identity changes, and avoid showing cached account data before identity resolution.
- `SEC-09.02` [implementation] Apply the same principle to retry and history-error handling.
- `SEC-09.03` [acceptance] A->logout->B and A->expired session->B tests show no A content, including when B has no messages or the history request fails
- `SEC-09.04` [acceptance] preview history remains isolated.
- `SEC-09.05` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-06 | Preserve grocery source and category metadata through Coach changes (P2)

Where to start looking (pointers only, not evidence): `src/lib/coach/tool-transaction.ts`, `supabase/migrations/20261120001400_coach_tool_transactions.sql`, `tests/database/coach-undo.sql`, `tests/unit/coach-mutation-persistence.test.ts`

- `DAT-06.01` [implementation] Preserve the authoritative rich item record and apply per-item commands or lossless patches.
- `DAT-06.02` [implementation] Separate the model-facing projection from the persisted grocery schema.
- `DAT-06.03` [implementation] Add a regression in which Coach adds an item to a recipe-derived list and leaves original metadata intact.
- `DAT-06.04` [acceptance] Existing source/category/serving fields survive Coach add/check/undo
- `DAT-06.05` [acceptance] recipe filters still return the same original items after reload.
- `DAT-06.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-08 | Persist expiring undo actions and workout sessions across workers (P2)

Where to start looking (pointers only, not evidence): `src/lib/coach/tool-transaction.ts`, `src/lib/coach/tools/workout-tools.ts`, `tests/database/coach-undo.sql`, `tests/database/log-transactions.sql`, `tests/unit/tools.test.ts`

- `DAT-08.01` [implementation] Persist short-lived pending actions and sessions in a user-scoped durable store with expiration and versioning, or explicitly narrow the UI promise until that is available.
- `DAT-08.02` [implementation] Enforce ownership for plan lookups and make retries idempotent.
- `DAT-08.03` [acceptance] An action still behaves correctly after a simulated worker restart or routing to a second instance
- `DAT-08.04` [acceptance] expired actions return an honest recoverable state.
- `DAT-08.05` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## OPS-03 | Make essential persistence failures visible and retryable (P2)

Where to start looking (pointers only, not evidence): `src/lib/coach/persistence.ts`, `src/lib/coach/tool-transaction.ts`, `tests/database/coach-incident-outbox.sql`, `tests/database/log-transactions.sql`, `tests/unit/coach-mutation-persistence.test.ts`

- `OPS-03.01` [implementation] Define which writes are essential for committing an action and which are recoverable background work.
- `OPS-03.02` [implementation] Use durable outbox/retry handling for noncritical events, report action persistence failures honestly, and add monitoring/correlation IDs without logging sensitive raw payloads.
- `OPS-03.03` [acceptance] Injected database failures produce the approved degraded or failed outcome
- `OPS-03.04` [acceptance] essential actions never silently lose required records
- `OPS-03.05` [acceptance] retries can be traced and do not duplicate events.
- `OPS-03.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
