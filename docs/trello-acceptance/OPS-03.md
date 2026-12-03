# OPS-03 | Make essential persistence failures visible and retryable

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users inside throwaway local Postgres 17 clusters and mocked sessions in vitest); no hosted accounts

## Commands run
| Command | Result |
|---|---|
| `run-db-gate.sh W 54403` (all 14 fixtures, PG 17.12, 33 migrations: 14 PASS, 0 FAIL) | pass |
| `npx vitest run tests/unit/coach-*.test.ts tests/unit/tools.test.ts tests/unit/apply-mutation.test.ts tests/unit/account-switch-isolation.test.ts tests/unit/persistence.test.ts tests/unit/preview-session.test.ts tests/unit/grocery-repository.test.ts` (19 files, 221 tests passed) | pass |
| `npm run test:unit` (77 files, 586 tests passed) | pass |
| `npx vitest run --config /private/tmp/fw-lane-3/scratch/vitest.config.mts` (verifier probes in /private/tmp/fw-lane-3/scratch: token tampering, SEC-09 hydration, malformed snapshots, post-commit write failure; 11 + 17 passed) | pass; with saveMessages failing after a commit the stream carries the mutation, "Done. I added Oats" and then an error event saying data is safe; with persistCoachKnowledge failing the turn is refused with 503 before any action |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| OPS-03.01 | verified | supabase/migrations/20261120001600_coach_incident_outbox.sql:1-2 states incidents are recoverable and domain receipts and audit rows stay in the committing transaction; supabase/migrations/20261120001400_coach_tool_transactions.sql:29-97 essential writes (mutations, receipt, audit, undo, draft) in one function; src/app/api/coach/turn/route.ts:452-454 and :426-433 context and memory writes that gate a turn fail closed | The definition lives in a migration comment and code structure, not a separate document. |
| OPS-03.02 | gap | Verified parts: sanitized provider-incident outbox (coach-incident-outbox.sql:16 ran, PASS), correlation id on audit rows (coach-confirmations.sql:106), and honest failed-action text (coach-turn-confirmation.test.ts persistence-failure case) | A failed commit leaves no server-side log of its cause or correlation, only an orphan mutation-requested audit row, so there is no monitoring signal for failed action commits. (P2, lane 3; test: A route test where commit_coach_tool fails and asserts a sanitized failure record carrying the correlation id and no raw input.) |
| OPS-03.03 | verified | tests/unit/coach-turn-confirmation.test.ts "emits no save receipt or mutation when persistence fails" ran, passed (failed outcome, no success text, no mutation-saved audit); tests/unit/coach-mutation-persistence.test.ts "rejects the action when its required transaction fails" ran, passed; tests/database/coach-incident-outbox.sql:8-22 failing incident sink degrades to the outbox, ran, PASS; post-commit failure probe /private/tmp/fw-lane-3/scratch/post-commit.probe.ts (scratch) | A message-save failure after a commit shows the success text then an error event. The error text says data is safe and a retry is idempotent, so it is a degraded outcome, but it is not covered by a repository test. |
| OPS-03.04 | verified | supabase/migrations/20261120001400_coach_tool_transactions.sql:29-97 and 20261118000200:98-206 audit row, receipt and mutation commit or roll back together; src/app/api/coach/turn/route.ts:583 audit insert failure stops the action before commit; /private/tmp/fw-lane-3/fixtures/lane3-probes.sql failing second step leaves no meal, receipt or audit row (scratch); tests/database/coach-confirmations.sql:24-34 ran, PASS |  |
| OPS-03.05 | gap | Verified parts: outbox row keyed by trace id, retry gives one provider_incident row (coach-incident-outbox.sql:20-22 ran, PASS); tool retries are deduplicated by receipt (log-transactions.sql:37-38) | Tool-action retries cannot be traced to each other: every attempt gets a fresh correlation id (route.ts:382), a receipt hit writes no audit row, and the orphan mutation-requested row carries no idempotency key. (P2, lane 3; test: A test that retries one idempotency key after a failed commit and asserts the audit rows from both attempts share a retrievable request key without duplicating the saved event.) |
| OPS-03.06 | verified | This file records the commit, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Hosted monitoring or alert delivery: none exists locally to test.
- Failure injection against real PostgREST: only function-level and mocked route failures were run.
