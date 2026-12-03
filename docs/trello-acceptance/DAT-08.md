# DAT-08 | Persist expiring undo actions and workout sessions across workers

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users inside throwaway local Postgres 17 clusters and mocked sessions in vitest); no hosted accounts

## Commands run
| Command | Result |
|---|---|
| `run-db-gate.sh W 54403` (all 14 fixtures, PG 17.12, 33 migrations: 14 PASS, 0 FAIL) | pass |
| `run-db-gate.sh W 54403 /private/tmp/fw-lane-3/fixtures/lane3-probes.sql` (verifier probe, scratch file, PASS; 6 tamper denials, expiry, foreign owner, rollback checks) | pass; foreign conversation cannot attach a draft, retry is idempotent |
| `npx vitest run tests/unit/coach-*.test.ts tests/unit/tools.test.ts tests/unit/apply-mutation.test.ts tests/unit/account-switch-isolation.test.ts tests/unit/persistence.test.ts tests/unit/preview-session.test.ts tests/unit/grocery-repository.test.ts` (19 files, 221 tests passed) | pass |
| `npm run test:unit` (77 files, 586 tests passed) | pass |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| DAT-08.01 | verified | supabase/migrations/20261118000150_coach_undo_storage.sql:3-16 coach_undo_receipts per user with expiry, 5 minute window at :73 and revision binding; supabase/migrations/20261120001400_coach_tool_transactions.sql:1-27 coach_workout_drafts (user, conversation, expires_at) and coach_tool_receipts, service-only grants; tests/database/coach-undo.sql:68-74 expiry and stale-revision discard, ran, PASS; tests/database/log-transactions.sql:35-39 draft saved with a 1 day expiry, ran, PASS | Preview users keep undo and workout draft in worker memory (route.ts:589-592); preview is not production persistence. |
| DAT-08.02 | verified | src/lib/coach/tool-transaction.ts:32-38 drafts loaded by user_id and conversation_id; :20-31 receipts by user and request; supabase/migrations/20261120001400_coach_tool_transactions.sql:3-9 composite FK to the owner's conversation; :41-47 commit refuses a foreign conversation and a changed retry; /private/tmp/fw-lane-3/fixtures/lane3-probes.sql foreign conversation draft refused, retry returns the receipt (scratch); tests/database/log-transactions.sql:37-38 retry gives one audit event, ran, PASS |  |
| DAT-08.03 | verified | src/app/api/coach/turn/route.ts:563-572 every signed-in action reloads receipt, revision and workout draft from the database; src/lib/coach/atomic-confirmation.ts:30-35 undo read by RPC; tests/unit/coach-confirmation-scope.test.ts "offers a saved undo on a fresh worker" ran, passed; tests/unit/coach-mutation-persistence.test.ts "reuses the action key across workers" ran, passed; tests/database/log-transactions.sql:31-38 second-worker retry of start_workout_session, ran, PASS; src/lib/coach/tools/workout-tools.ts:96-103 draft helpers keep no module-level per-user state |  |
| DAT-08.04 | verified | src/lib/coach/tool-transaction.ts:24 and :35 expired receipts and drafts are filtered out; tests/database/coach-undo.sql:68-71 expired undo is not served, ran, PASS; src/lib/coach/tools/meta-tools.ts:147 "nothing to undo in the last 5 minutes"; workout-tools.ts:429 error text "No active workout session. Call start_workout_session first."; tests/unit/tools.test.ts undo and log_set empty-state cases ran, passed; src/app/api/coach/turn/route.ts:692 and :708-709 expired or unavailable cards answer "no longer available" or "ask me to do it again for a fresh card"; coach-confirmation-scope.test.ts expired_token ran, passed | The expired-draft read predicate is code-read only; no repository test inserts an expired draft. |
| DAT-08.05 | verified | This file records the commit, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Real second server instance routing: simulated by separate transactions and mocks only.
- Preview-mode worker restart: preview state is in memory by design and was not tested.
