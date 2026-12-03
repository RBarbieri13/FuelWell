# LEG-02 | Separate Founding 100 reservation from entitlement activation

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users, roles authenticated and service_role); no hosted account

## Commands run
| Command | Result |
|---|---|
| `run-db-gate.sh W 54405` (all 14 fixtures, throwaway Postgres 17.12, 33 migrations) | 14 PASS, 0 FAIL. account-isolation, account-storage-lifecycle, artifact-owner-relationships, coach-confirmation-race, coach-confirmations, coach-incident-outbox, coach-metering, coach-undo, log-transaction-race, log-transactions, marketing-legacy-link, marketing-signup, marketing-welcome-race, release-probes all PASS |
| /private/tmp/fw-lane-5/leg-extra.sql through the gate | PASS; see /private/tmp/fw-lane-5/leg-extra.out |
| `npx vitest run` on 28 lane files (supabase-migration-runner, use-meal-plan, calendar-day, goal-target-policy, account-delete-route, account-export-route, account-object-export, meal-plan-repository, meal-plan-route, day-log-repository, use-day-log, account-switch-isolation, authenticated-storage-authority, authenticated-storage-migration, authenticated-storage-routes, founders-email, founders-signup, goal-context, use-goal-context-store, coach-confirmation-scope, tools, coach-turn-confirmation, supabase-fitness-grocery-migration, supabase-account-controls-migration, supabase-meal-plan-migration, profile-preferences, preferences-sync, preview-session) | 28 files, 274 tests passed |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| LEG-02.01 | verified | supabase/migrations/20261120110100_legacy_account_commerce.sql:52-75 reserve_founding100 inserts a reservation only; the archived original (ios/supabase/archive/202605260001_phase7_founding100.sql) also wrote subscription_entitlements; tests/database/marketing-legacy-link.sql:74-76 ran, passed: 'reservation activated entitlement' check |  |
| LEG-02.02 | owner-blocked | Verified-event path: migration lines 77-125 record_subscription_validation_event requires role service_role, provider stripe or revenue_cat, a non-empty provider event id; sandbox events create no entitlement; ad-hoc /private/tmp/fw-lane-5/leg-extra.sql ran: provider 'manual' and missing event id refused, authenticated callers refused (42501), sandbox event recorded without an entitlement; No provider webhook or validation endpoint exists in src (the Phase 7 check script names src/app/api/subscriptions/validate-provider/route.ts, which is absent), and no owner-authorized promotional grant path exists; docs/FOUNDERS-SIGNUP.md:17 says manual grants need a separate approved policy | Unblocker: Founders terms and welcome dates approval. Which grant path ships depends on the commercial policy. |
| LEG-02.03 | owner-blocked | docs/FOUNDERS-SIGNUP.md:17 records no commercial policy decision; the migration deliberately grants nothing on reservation | Unblocker: Founders terms and welcome dates approval. |
| LEG-02.04 | verified | tests/database/marketing-legacy-link.sql:74-76 reservation leaves subscription_entitlements empty, ran, passed; Ad-hoc leg-extra.sql: as authenticated, direct insert into subscription_entitlements refused (42501), direct update of an entitlement and of reservations affects no rows (RLS), direct insert into founding100_reservations refused |  |
| LEG-02.05 | verified | tests/database/marketing-legacy-link.sql:92-102 ran, passed: the same provider event sent twice leaves 1 validation event and 1 active entitlement; Ad-hoc leg-extra.sql: the same event id for a different user refused (23514 'Provider event identity conflict'); event rows carry provider, environment, event id, validated_at and metadata |  |
| LEG-02.06 | verified | tests/database/marketing-legacy-link.sql:67-90 ran, passed: positions are stable on repeat reservation, 100 occupied positions refuse a new one with 'Founding 100 is sold out'; tests/database/marketing-signup.sql and tests/database/marketing-welcome-race.sh ran in the gate, passed |  |
| LEG-02.07 | verified | docs/trello-acceptance/LEG-02.md records commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, commands run and results, and skipped or blocked checks |  |

## Skipped or blocked checks
- Commercial policy for Founders entitlements and promotional grants: owner-blocked (Founders terms and welcome dates approval).
- No provider webhook or validation endpoint exists in this repository to test end to end.
