# DAT-05 | Enforce parent ownership in child database relationships

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (two synthetic users, role authenticated with request.jwt.claims)

## Commands run
| Command | Result |
|---|---|
| `run-db-gate.sh W 54405` (all 14 fixtures, throwaway Postgres 17.12, 33 migrations) | 14 PASS, 0 FAIL. account-isolation, account-storage-lifecycle, artifact-owner-relationships, coach-confirmation-race, coach-confirmations, coach-incident-outbox, coach-metering, coach-undo, log-transaction-race, log-transactions, marketing-legacy-link, marketing-signup, marketing-welcome-race, release-probes all PASS |
| /private/tmp/fw-lane-5/dat05-forged-children.sql through the gate script | PASS; 11 forged writes rejected, legitimate children accepted, parent deletes cascade only within the owner; output /private/tmp/fw-lane-5/dat05.out |
| `npx vitest run` on 28 lane files (supabase-migration-runner, use-meal-plan, calendar-day, goal-target-policy, account-delete-route, account-export-route, account-object-export, meal-plan-repository, meal-plan-route, day-log-repository, use-day-log, account-switch-isolation, authenticated-storage-authority, authenticated-storage-migration, authenticated-storage-routes, founders-email, founders-signup, goal-context, use-goal-context-store, coach-confirmation-scope, tools, coach-turn-confirmation, supabase-fitness-grocery-migration, supabase-account-controls-migration, supabase-meal-plan-migration, profile-preferences, preferences-sync, preview-session) | 28 files, 274 tests passed |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| DAT-05.01 | verified | supabase/migrations/20260712200713_fitness_grocery_foundation.sql:44-46,72-74,139-141 and supabase/migrations/20261120001100_owner_relationships.sql:17-28 define composite (id,user_id) foreign keys for exercises, sets, grocery items; tests/database/artifact-owner-relationships.sql:6-10 ran in the gate: all five owner-aware FKs exist and are validated |  |
| DAT-05.02 | verified | supabase/migrations/20261120001100_owner_relationships.sql:30-48 artifact_conversation_owner_fk, artifact_message_conversation_fk and artifact_message_requires_conversation; tests/database/artifact-owner-relationships.sql:11-20 ran: deleting a conversation detaches the artifact and keeps it for its owner |  |
| DAT-05.03 | gap | My ad-hoc /private/tmp/fw-lane-5/dat05-forged-children.sql passed in the gate and drives inserts and updates as role authenticated (SQL level, not PostgREST HTTP) | GAP (lane 5, P2): No committed fixture writes as the authenticated role to attempt forged cross-owner children; tests/database/artifact-owner-relationships.sql only checks that five constraints exist, and tests/unit/supabase-fitness-grocery-migration.test.ts greps the SQL text. Files: tests/database/artifact-owner-relationships.sql. Test needed: Add the forged-child attempts from /private/tmp/fw-lane-5/dat05-forged-children.sql to a committed fixture (and, when staging exists, repeat through PostgREST). |
| DAT-05.04 | verified | Ad-hoc fixture /private/tmp/fw-lane-5/dat05-forged-children.sql, run through the gate script, PASS: 11 forged writes as role authenticated all rejected (23503 foreign key x9, 23514 x1, 42501 RLS x1): exercise, set, grocery item and artifact rows pointing at another user's parent, mixed session/exercise pairs, update re-pointing, message from another conversation; The committed fixture does not contain these attempts (see DAT-05.03) |  |
| DAT-05.05 | verified | Same ad-hoc fixture: as user A, an exercise, a set, a grocery item and an artifact tied to A's own parents were inserted and accepted; tests/database/log-transactions.sql ran, passed: apply_log_change writes meals, items and workout rows for a real owner |  |
| DAT-05.06 | verified | Ad-hoc fixture: after deleting A's workout session, grocery list and conversation, A's children cascade and every B row (exercise, set, grocery item, message) remains; A's artifact is detached with conversation and message set to NULL; tests/database/artifact-owner-relationships.sql:11-20 ran, passed |  |
| DAT-05.07 | verified | docs/trello-acceptance/DAT-05.md records commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, commands run and results, and skipped or blocked checks |  |

## Skipped or blocked checks
- Writes through the PostgREST HTTP layer: not possible without a hosted or Supabase-stack target; the ad-hoc fixture uses role authenticated and request.jwt.claims at SQL level.
