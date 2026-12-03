# SEC-07 | Enforce server-bound confirmation for destructive Coach actions

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users inside throwaway local Postgres 17 clusters and mocked sessions in vitest); no hosted accounts

## Commands run
| Command | Result |
|---|---|
| `npx vitest run tests/unit/coach-*.test.ts tests/unit/tools.test.ts tests/unit/apply-mutation.test.ts tests/unit/account-switch-isolation.test.ts tests/unit/persistence.test.ts tests/unit/preview-session.test.ts tests/unit/grocery-repository.test.ts` (19 files, 221 tests passed) | pass |
| `run-db-gate.sh W 54403` (all 14 fixtures, PG 17.12, 33 migrations: 14 PASS, 0 FAIL) | pass |
| `run-db-gate.sh W 54403 /private/tmp/fw-lane-3/fixtures/lane3-probes.sql` (verifier probe, scratch file, PASS; 6 tamper denials, expiry, foreign owner, rollback checks) | pass; expired nonce returns unavailable and is not consumed; foreign conversation and foreign owner cannot delete; tool and mutation kind must pair; cancel consumes the nonce; replay returns used; one audit row |
| `npx vitest run --config /private/tmp/fw-lane-3/scratch/vitest.config.mts` (verifier probes in /private/tmp/fw-lane-3/scratch: token tampering, SEC-09 hydration, malformed snapshots, post-commit write failure; 11 + 17 passed) | pass; altered payload and altered signature give invalid_signature, a different secret fails, no secret in production issues no token |
| `npm run test:unit` (77 files, 586 tests passed) | pass |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| SEC-07.01 | verified | src/lib/coach/confirmation.ts:87-114 token v3 binds user, login session, conversation, tool, input hash, target hash, 10 minute expiry and a random nonce, HMAC signed; supabase/migrations/20260809174000_coach_confirmation_uses.sql and 20261118000200_coach_atomic_confirmations.sql:98-100 nonce hash consumed once inside the commit; src/app/api/coach/turn/route.ts:606-625 only the server issues the card, from a verified JWT session | The pending action is a signed stateless token plus a server-side single-use nonce ledger, not a stored pending row. |
| SEC-07.02 | verified | src/app/api/coach/turn/route.ts:682 destructive tools take the token path; non-destructive card taps run directly; src/app/api/coach/turn/route.ts:898-936 provider-chosen destructive tools only propose a card and never execute; supabase/migrations/20261118000200_coach_atomic_confirmations.sql:104-114 the commit function whitelists which mutation kind each destructive tool may carry; supabase/migrations/20261120001400_coach_tool_transactions.sql:67 commit_coach_tool refuses every destructive kind; grep for getTool and commit callers: only the turn route; no other route reaches a destructive path |  |
| SEC-07.03 | verified | src/lib/coach/server-snapshot.ts:11-23 reads through the user-scoped client; src/lib/coach/persistence.ts:15-38 conversation check filters user_id; supabase/migrations/20261118000200_coach_atomic_confirmations.sql:90-94 the commit locks and checks conversation ownership; tests/database/account-isolation.sql ran, PASS; /private/tmp/fw-lane-3/fixtures/lane3-probes.sql foreign owner and foreign conversation cannot remove a meal (scratch) |  |
| SEC-07.04 | verified | tests/unit/coach-turn-confirmation.test.ts: missing token rejected and run not called; replay returns "already used" and run called once; changed target and earlier-login session rejected, ran, passed; tests/unit/coach-confirmation-scope.test.ts: wrong_user, wrong_session, missing_session, wrong_conversation, wrong_tool, wrong_input, changed_target, expired_token, unsupported_version, ran, passed; /private/tmp/fw-lane-3/scratch/token.probe.ts altered payload and signature give invalid_signature (scratch); /private/tmp/fw-lane-3/fixtures/lane3-probes.sql SQL level: expired, foreign, replayed and mismatched approvals change nothing (scratch); tests/database/coach-confirmations.sql:19 changed state returns changed; :45 reused nonce returns used, ran, PASS | Forged-signature, SQL expiry and foreign-owner proof comes from scratch probes, not repository tests. |
| SEC-07.05 | verified | tests/database/coach-confirmations.sql:35-46 one approval deletes the meal, writes one mutation-saved audit row and one nonce row, replay returns used, ran, PASS; tests/database/coach-confirmation-race.sh ran, PASS: two concurrent approvals give saved plus changed and one audit row; tests/unit/coach-turn-confirmation.test.ts replay case ran, passed |  |
| SEC-07.06 | verified | This file records the commit, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Real Supabase JWT session_id claims (verifiedConfirmationSession) are mocked in unit tests; not run against a real auth service.
- Browser confirm card flow (tests/coach.spec.ts destructive confirm is tagged live): not run.
