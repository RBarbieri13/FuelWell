# DAT-02 | Build signed-in Coach context from authoritative server data

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users inside throwaway local Postgres 17 clusters and mocked sessions in vitest); no hosted accounts

## Commands run
| Command | Result |
|---|---|
| `npx vitest run tests/unit/coach-*.test.ts tests/unit/tools.test.ts tests/unit/apply-mutation.test.ts tests/unit/account-switch-isolation.test.ts tests/unit/persistence.test.ts tests/unit/preview-session.test.ts tests/unit/grocery-repository.test.ts` (19 files, 221 tests passed) | pass |
| `npm run test:unit` (77 files, 586 tests passed) | pass |
| `npx vitest run --config /private/tmp/fw-lane-3/scratch/vitest.config.mts` (verifier probes in /private/tmp/fw-lane-3/scratch: token tampering, SEC-09 hydration, malformed snapshots, post-commit write failure; 11 + 17 passed) | pass; malformed preview snapshots (totals mismatch, bad meals, 501 grocery rows, bad date) and a 6-attachment request all return HTTP 400 |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| DAT-02.01 | verified | src/app/api/coach/turn/route.ts:426-431 signed-in turns load the snapshot with loadCoachDaySnapshot(storageClient, userId) and replace client history with loadRecentMessages; src/app/api/coach/turn/route.ts:439-442 body.snapshot is read only in the preview branch; src/lib/coach/server-snapshot.ts:11-62 builds profile, meals, workouts, grocery, body log and goal context for the session user; tests/unit/coach-server-snapshot.test.ts ran, passed | No separate allowed-transient-input merge exists for signed-in turns; the only transient inputs are the new user message and its attachments (route.ts:374, 435-438). Read that way the item holds. |
| DAT-02.02 | verified | src/lib/coach/preview-snapshot.ts:8-50 bounded schema with totals-consistency refine and server-derived goalContext; src/app/api/coach/turn/route.ts:226-257 attachment schema (max 5, size cap, base64 length and size check) and request limits; tests/unit/coach-preview-snapshot.test.ts ran, passed (totals, structure, size, date); /private/tmp/fw-lane-3/scratch/post-commit.probe.ts probe: 6 attachments returned 400 (scratch, not in repo) | No in-repo test covers attachment limits; the attachment proof is the scratch probe plus the schema read. |
| DAT-02.03 | verified | src/lib/coach/knowledge.ts:223-236 mergeCoachKnowledge takes current facts from this read and keeps only dated daySummaries from earlier days; src/lib/coach/persistence.ts:240-248 loadCoachKnowledge trusts only source_version=1; persist writes source_version 1 at :278; supabase/migrations/20261118000000_coach_knowledge_authority.sql:1-6 legacy memory rows default to source_version 0 and are kept out of trusted reads; src/lib/coach/knowledge.ts:293 inferred patterns are labelled uncertain in the prompt; tests/unit/coach-knowledge.test.ts:175 stale same-day facts replaced, ran, passed | Provenance is record-level (source_version, dated summaries, inferred section), not a per-fact field. |
| DAT-02.04 | verified | tests/unit/coach-turn-confirmation.test.ts "executes destructive confirmations only with a matching token and uses the server goal context" sends a contradictory client snapshot (goal plan client-goal-plan) and asserts the tool ran against the server profile and goalPlan server-goal-plan; ran, passed; src/app/api/coach/turn/route.ts:426-431 same code path serves ordinary chat turns | The test mocks loadCoachDaySnapshot; the real SQL read is covered only by the server-snapshot unit test with mocked repositories. |
| DAT-02.05 | verified | src/app/api/coach/turn/route.ts:440-441 malformed preview snapshot returns 400 "Invalid preview day."; tests/unit/coach-preview-snapshot.test.ts ran, passed; route-level probe /private/tmp/fw-lane-3/scratch/post-commit.probe.ts: four malformed snapshots returned 400, scratch; tests/unit/coach-turn-confirmation.test.ts "stops on an account transition or failed context read" ran: failed context read returns 503, no tool runs |  |
| DAT-02.06 | owner-blocked | tests/unit/coach-knowledge.test.ts:12 two different users produce different retrieved context, ran, passed; tests/unit/coach-server-snapshot.test.ts asserts every repository is called with the session owner, ran, passed; tests/database/account-isolation.sql ran in the gate, PASS | Staging database and two test accounts. Note: Local proof uses mocked repositories and synthetic snapshots. Two real profiles with real rows need a hosted database. |
| DAT-02.07 | verified | This file records the commit, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Two real accounts on a hosted database (DAT-02.06): not run, needs a staging database.
- Browser suites: not run, lane notes exclude them.
- No Next.js build run; this lane changed no code.
