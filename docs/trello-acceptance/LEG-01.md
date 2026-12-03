# LEG-01 | Verify and secure legacy marketing-account email linkage

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: local fixture accounts (synthetic users, disposable transaction); no hosted account

## Commands run
| Command | Result |
|---|---|
| `run-db-gate.sh W 54405` (all 14 fixtures, throwaway Postgres 17.12, 33 migrations) | 14 PASS, 0 FAIL. account-isolation, account-storage-lifecycle, artifact-owner-relationships, coach-confirmation-race, coach-confirmations, coach-incident-outbox, coach-metering, coach-undo, log-transaction-race, log-transactions, marketing-legacy-link, marketing-signup, marketing-welcome-race, release-probes all PASS |
| /private/tmp/fw-lane-5/leg-extra.sql through the gate | PASS; 18 outcome rows in /private/tmp/fw-lane-5/leg-extra.out |
| `npx vitest run` on 28 lane files (supabase-migration-runner, use-meal-plan, calendar-day, goal-target-policy, account-delete-route, account-export-route, account-object-export, meal-plan-repository, meal-plan-route, day-log-repository, use-day-log, account-switch-isolation, authenticated-storage-authority, authenticated-storage-migration, authenticated-storage-routes, founders-email, founders-signup, goal-context, use-goal-context-store, coach-confirmation-scope, tools, coach-turn-confirmation, supabase-fitness-grocery-migration, supabase-account-controls-migration, supabase-meal-plan-migration, profile-preferences, preferences-sync, preview-session) | 28 files, 274 tests passed |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| LEG-01.01 | verified | supabase/migrations/20261120110100_legacy_account_commerce.sql:5-48 replaces link_marketing_signup_to_user: auth.uid() must equal the target, the email comes from auth.users (confirmed, no pending email_change) and must equal the supplied email, existing owners are never reassigned (lines 18-33); tests/database/marketing-legacy-link.sql ran in the gate, passed; the fixture loads the archived native SQL, then this migration, then exercises the function; Scope: the migration only acts where the native function already exists (line 5 to_regprocedure guard); the web chain has no such function, so on the shipping web schema there is nothing to link |  |
| LEG-01.02 | verified | docs/FOUNDERS-SIGNUP.md:17 states alternate emails must finish the Auth email verification flow first; the function enforces it by requiring email_confirmed_at and an empty email_change (migration lines 18-19); tests/database/marketing-legacy-link.sql:36-54 pending change and unconfirmed email both refused (42501) | The challenge is Supabase Auth's own email confirmation; no custom challenge exists. |
| LEG-01.03 | gap | grep for audit or previous link events across docs, tools, supabase and ios/supabase finds nothing | GAP (lane 7, P1): No audit query, script or procedure exists to review earlier link events (marketing_signups and founders_100 rows linked by the previous function) for links whose signed email did not belong to the linking account. Files: tools/supabase/audit-marketing-links.sql. Test needed: A read-only audit query plus a database fixture that seeds a mismatched legacy link and asserts the query reports it; running it on staging is owner-blocked (Staging database and two test accounts). |
| LEG-01.04 | verified | tests/database/marketing-legacy-link.sql:16-33,59-66 ran, passed: a different signed email is refused, the other lead stays unlinked, an account already owned by another user is refused; Ad-hoc /private/tmp/fw-lane-5/leg-extra.sql ran, passed: linking victim@ email, and linking as another user id, refused (42501); direct updates of auth_user_id on marketing_signups and founders_100 as authenticated affect no rows |  |
| LEG-01.05 | owner-blocked | tests/database/marketing-legacy-link.sql:36-54 changed (pending), unverified and mismatched emails are refused until Auth confirmation completes, ran, passed; docs/FOUNDERS-SIGNUP.md:17 names the Auth verification flow as the route for an alternate email | Unblocker: Founders terms and welcome dates approval. The mechanism refuses unverified and changed emails locally; whether the Auth email flow is the approved challenge is not recorded in the repo. |
| LEG-01.06 | verified | Ad-hoc /private/tmp/fw-lane-5/leg-extra.sql: a link and an entitlement made by the original native function survive applying the migration (links intact, entitlement preserved), the owner can re-link their own email (accepted, 1 row); supabase/migrations/20261120110100_legacy_account_commerce.sql header and body contain no data-changing statement on existing rows |  |
| LEG-01.07 | verified | docs/trello-acceptance/LEG-01.md records commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, commands run and results, and skipped or blocked checks |  |

## Skipped or blocked checks
- Review of link events that already exist in a hosted database: owner-blocked (Staging database and two test accounts) and not possible locally.
- Behaviour on the hosted web database, where the native functions may not exist: not checked.
