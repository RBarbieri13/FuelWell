# DAT-03 | Make multi-step saves atomic and acknowledge committed results

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users inside throwaway local Postgres 17 clusters and mocked sessions in vitest); no hosted accounts

## Commands run
| Command | Result |
|---|---|
| `run-db-gate.sh W 54403` (all 14 fixtures, PG 17.12, 33 migrations: 14 PASS, 0 FAIL) | pass |
| `run-db-gate.sh W 54403 /private/tmp/fw-lane-3/fixtures/lane3-probes.sql` (verifier probe, scratch file, PASS; 6 tamper denials, expiry, foreign owner, rollback checks) | pass; a two-mutation commit where the second step is refused leaves no meal, receipt or audit row; stale revision raises serialization_failure; retry returns the receipt without duplicates |
| `npx vitest run tests/unit/coach-*.test.ts tests/unit/tools.test.ts tests/unit/apply-mutation.test.ts tests/unit/account-switch-isolation.test.ts tests/unit/persistence.test.ts tests/unit/preview-session.test.ts tests/unit/grocery-repository.test.ts` (19 files, 221 tests passed) | pass |
| `npm run test:unit` (77 files, 586 tests passed) | pass |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| DAT-03.01 | verified | supabase/migrations/20261120001400_coach_tool_transactions.sql:29-97 commit_coach_tool applies mutations, goal context, workout draft, undo, audit and receipt in one function call with a revision check at :49; supabase/migrations/20261120001300_log_transactions.sql:15-43 apply_log_change with owner check, receipt and revision check; src/app/api/coach/turn/route.ts:587 a signed-in mutation with no transaction throws instead of saving; tests/database/log-transactions.sql and log-transaction-race.sh ran, PASS |  |
| DAT-03.02 | verified | src/app/api/coach/turn/route.ts:582-602 the mutation event is emitted only after commitCoachTool or commitCoachConfirmation returns; src/lib/coach/client-store.ts:254-272 createCoachMutationAckBuffer applies staged mutations only at turn_done; signed-in mutation events reload stores by GET (client-store.ts:751-766); tests/unit/authenticated-storage-authority.test.ts:169 and :297 ran in the full suite, passed; tests/unit/coach-turn-confirmation.test.ts "emits no save receipt or mutation when persistence fails" ran, passed |  |
| DAT-03.03 | verified | src/lib/coach/client-store.ts:677 the client sends an idempotency-key; :848-857 retryLastTurn reuses the same requestKey; src/app/app/coach/page.tsx:630-634 renders the Try again control; src/app/api/coach/turn/route.ts:469 and :563-564 turn key to per-tool request id; src/lib/coach/tool-transaction.ts:20-31 loadToolReceipt returns the stored result and rejects a changed retry; tests/database/log-transactions.sql:19 and :38 retry returns the same revision and writes one workout audit event, ran, PASS; /private/tmp/fw-lane-3/fixtures/lane3-probes.sql retry of a log_meal commit returns the receipt and a changed input hash is rejected (scratch); tests/unit/coach-mutation-persistence.test.ts ran, passed (commit failure rejects the action) | The browser test of the Try again click (tests/coach.spec.ts:143) was not run in this lane. |
| DAT-03.04 | verified | tests/database/log-transactions.sql:24-29 an invalid numeric inside a meal edit leaves the previous meal intact, ran, PASS; tests/database/coach-confirmations.sql:24-34 a failing confirmation leaves the meal, nonce and audit untouched, ran, PASS; /private/tmp/fw-lane-3/fixtures/lane3-probes.sql two-step commit_coach_tool rollback (scratch) |  |
| DAT-03.05 | verified | tests/database/log-transaction-race.sh ran, PASS: two concurrent grocery replacements give one commit and one "Saved data changed" conflict; tests/database/coach-confirmation-race.sh ran, PASS: concurrent approvals give saved plus changed and one audit row; src/app/api/grocery-list/route.ts:33 and day-log/route.ts:52 map the conflict to HTTP 409 |  |
| DAT-03.06 | verified | tests/unit/coach-turn-confirmation.test.ts "emits no save receipt or mutation when persistence fails" ran, passed: no mutation event, no "I added" text, no mutation-saved audit; src/app/api/coach/turn/route.ts:582-602 success text and mutation event come after the commit call | A provider-streamed reply can still say it is adding something before its tool call commits; the committed acknowledgment is the mutation event. |
| DAT-03.07 | verified | This file records the commit, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Browser suites (tests/coach.spec.ts failed-turn and Try again click): not run, lane notes exclude them.
- Hosted database concurrency: not run, local PG 17 only.
