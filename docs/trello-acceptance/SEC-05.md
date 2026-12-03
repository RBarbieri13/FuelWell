# SEC-05 | Make Coach audit records append only and tamper resistant

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users inside throwaway local Postgres 17 clusters and mocked sessions in vitest); no hosted accounts

## Commands run
| Command | Result |
|---|---|
| `run-db-gate.sh W 54403` (all 14 fixtures, PG 17.12, 33 migrations: 14 PASS, 0 FAIL) | pass |
| `run-db-gate.sh W 54403 /private/tmp/fw-lane-3/fixtures/lane3-probes.sql` (verifier probe, scratch file, PASS; 6 tamper denials, expiry, foreign owner, rollback checks) | pass; as authenticated: own rows readable, foreign rows hidden, UPDATE, DELETE, INSERT and TRUNCATE denied; as service_role: UPDATE and DELETE denied; anon reads nothing; account deletion cascades only that owner's rows |
| `run-db-gate.sh W 54403 /private/tmp/fw-lane-3/fixtures/lane3-probes-regress2.sql` (probe with GRANT DELETE ON coach_audit TO service_role prepended: FAIL "SERVICE DELETE ALLOWED", so the probe detects a loosened grant) | fails as intended |
| `npm run test:unit` (77 files, 586 tests passed) | pass |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| SEC-05.01 | verified | supabase/migrations/20261118090000_coach_paid_usage.sql:42-49 drops the manage-own policy, adds a SELECT-only owner policy, revokes all, grants service_role SELECT and INSERT only; supabase/migrations/20261120000100_goal_target_policy.sql:29-30 table comment states the retention model: rows stay for the life of the account and cascade on authorized account deletion; src/app/api/coach/audit/route.ts:16-26 owner-scoped read; tests/database/coach-metering.sh:28-37 asserts no INSERT, UPDATE, DELETE or TRUNCATE for anon and authenticated and no UPDATE, DELETE or TRUNCATE for service_role on coach_audit, ran, PASS | The retention model is a table comment only. Concrete retention periods belong to PRV-01 and need the Privacy and retention rules approval. |
| SEC-05.02 | verified | supabase/migrations/20261118090000_coach_paid_usage.sql:45-49 no UPDATE, DELETE or TRUNCATE for any client or service role; grep of supabase/migrations: no function updates or deletes coach_audit rows; the only removal path is the auth.users cascade; /private/tmp/fw-lane-3/fixtures/lane3-probes.sql account deletion removes only that owner's audit rows (scratch); tests/unit/account-delete-route.test.ts ran in the full suite, passed |  |
| SEC-05.03 | verified | /private/tmp/fw-lane-3/fixtures/lane3-probes.sql as authenticated: own row readable, foreign row invisible, UPDATE, DELETE, INSERT and TRUNCATE each raise insufficient_privilege, row unchanged (scratch probe, PASS); `run-db-gate.sh W 54403 /private/tmp/fw-lane-3/fixtures/lane3-probes-regress2.sql` (probe with GRANT DELETE ON coach_audit TO service_role prepended: FAIL "SERVICE DELETE ALLOWED", so the probe detects a loosened grant); tests/database/coach-metering.sh:28-37 catalog-level privilege assertion, ran, PASS | Only the scratch probe actually attempts the writes; the in-repo fixture checks privileges in the catalog. |
| SEC-05.04 | verified | tests/database/coach-confirmations.sql:104-106 asserts six audit rows each with result_summary, ts and the request correlation_id, ran, PASS; supabase/migrations/20261120000100_goal_target_policy.sql:26-28 correlation_id column defaults from the x-fuelwell-correlation-id header; supabase/migrations/20261118090000 and 20260611180100_coach_tables.sql:36-43 columns user_id (actor), tool (action), result_summary (outcome), ts | Outcome is a free-text result_summary, not an enum. |
| SEC-05.05 | owner-blocked | Local half proven: scratch probe tamper attempts denied and tests/database/coach-metering.sh:28-37, see SEC-05.03; No staging database exists on this Mac | Staging database and two test accounts. Note: Tampering attempts must be run against hosted staging with real roles. |
| SEC-05.06 | verified | This file records the commit, account mode, commands and skipped checks |  |

## Skipped or blocked checks
- Tamper attempts through PostgREST on staging (SEC-05.05): needs a staging database and two test accounts.
- Role setup is the local supabase-fixture.sql stand-in, not Supabase's real role definitions; hosted privilege state is unchecked.
