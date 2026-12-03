# Lane 5 checklist: Data and database

Checklist text is verbatim from the 2026-11-20 board export. It carries no claim about whether an item is done.

## DAT-01 | Scope and restore goals integrations and meal plans per user (P1)

Where to start looking (pointers only, not evidence): `src/lib/use-meal-plan.ts`, `tests/database/account-isolation.sql`, `tests/unit/use-meal-plan.test.ts`

- `DAT-01.01` [implementation] Introduce user-scoped state lifecycles and an explicit preview-only seed.
- `DAT-01.02` [implementation] Persist meal planning in a real per-user data model, hydrate goals/integrations from the server, and make an empty real account genuinely empty.
- `DAT-01.03` [implementation] Clear and reinitialize all stores on account/date changes.
- `DAT-01.04` [acceptance] Two users on one browser never share goals/plans
- `DAT-01.05` [acceptance] a new browser restores the same real plan
- `DAT-01.06` [acceptance] a new user sees no invented logged meals
- `DAT-01.07` [acceptance] network failure is shown as unavailable, not substituted with sample progress.
- `DAT-01.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-04 | Reconcile native and web migration trees against staging (P1)

Where to start looking (pointers only, not evidence): `ios/supabase/archive/README.md`, `tools/supabase/check-web-lineage.sql`

- `DAT-04.01` [implementation] Identify each tree’s intended target, choose a canonical migration chain for the shipping web-first product, and compare it with staging introspection.
- `DAT-04.02` [implementation] Write explicit additive repair migrations where needed.
- `DAT-04.03` [implementation] Mark historical native migrations as archival or separate-target only; never drop production tables as an initial repair.
- `DAT-04.04` [acceptance] A fresh database and an upgrade database both reach the same expected schema
- `DAT-04.05` [acceptance] all app queries succeed
- `DAT-04.06` [acceptance] migration ledger and environment mapping are documented
- `DAT-04.07` [acceptance] conflicting trees cannot be applied accidentally.
- `DAT-04.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-05 | Enforce parent ownership in child database relationships (P2)

Where to start looking (pointers only, not evidence): `tests/database/account-isolation.sql`, `tests/database/artifact-owner-relationships.sql`, `tests/unit/supabase-fitness-grocery-migration.test.ts`

- `DAT-05.01` [implementation] Enforce owner-consistent relationships with composite foreign keys or explicit parent-owner checks in WITH CHECK policies.
- `DAT-05.02` [implementation] Include artifact conversation/message relationships where applicable.
- `DAT-05.03` [implementation] Test direct Data API writes, not just repository-generated requests.
- `DAT-05.04` [acceptance] Forged cross-owner workout/grocery child links are rejected by the database
- `DAT-05.05` [acceptance] legitimate children remain usable
- `DAT-05.06` [acceptance] deleting a parent cannot unexpectedly affect another user’s linked child.
- `DAT-05.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-07 | Fix local calendar dates and open-tab day rollover (P1)

Where to start looking (pointers only, not evidence): `src/components/calendar-day-sync.tsx`, `src/lib/calendar-day.ts`, `tests/database/log-transactions.sql`, `tests/unit/calendar-day.test.ts`

- `DAT-07.01` [implementation] Define a user time-zone-aware business date, pass it consistently through UI/API/repositories, and recalculate stores on rollover, visibility regain, and date navigation.
- `DAT-07.02` [implementation] Convert local day bounds into UTC instants deliberately rather than treating a local label as UTC midnight.
- `DAT-07.03` [acceptance] Tests cover Chicago evening, UTC midnight, local midnight, daylight-saving transitions, travel, and a continuously open tab
- `DAT-07.04` [acceptance] all surfaces reconcile the same day.
- `DAT-07.05` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## PRV-01 | Implement supported export deletion and retention workflows (P1)

Where to start looking (pointers only, not evidence): `docs/ACCOUNT-DATA-LIFECYCLE.md`, `tests/database/account-storage-lifecycle.sql`

- `PRV-01.01` [implementation] Implement and test an authorized export/delete process, or establish a real monitored manual support process with honest UI/copy while implementation proceeds.
- `PRV-01.02` [implementation] Reconcile disclosures with actual provider data flows and retention.
- `PRV-01.03` [implementation] Obtain appropriate privacy review rather than claiming compliance from code alone.
- `PRV-01.04` [acceptance] A dedicated staging user can export and request deletion through the documented route
- `PRV-01.05` [acceptance] object cleanup and cache invalidation are checked
- `PRV-01.06` [acceptance] failure/retry cases do not leave falsely completed requests
- `PRV-01.07` [acceptance] published promises match reality.
- `PRV-01.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-08 | Unify goal limits and confirm high-impact target changes (P1)

Where to start looking (pointers only, not evidence): `src/lib/goal-target-policy.ts`, `supabase/migrations/20261120000100_goal_target_policy.sql`, `tests/database/coach-confirmations.sql`, `tests/unit/goal-target-policy.test.ts`

- `SEC-08.01` [implementation] Create one approved target policy used by onboarding, settings, tools, and persistence.
- `SEC-08.02` [implementation] Require explicit server-bound confirmation for high-impact target changes.
- `SEC-08.03` [implementation] Validate floor <= target <= ceiling and relevant profile constraints, with professional product/clinical review of the policy itself.
- `SEC-08.04` [acceptance] All entry points share the same approved limits
- `SEC-08.05` [acceptance] contradictory targets are rejected
- `SEC-08.06` [acceptance] high-impact changes require a reviewable approval
- `SEC-08.07` [acceptance] boundary tests cover unsafe edge combinations.
- `SEC-08.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## LEG-01 | Verify and secure legacy marketing-account email linkage (P1)

Where to start looking (pointers only, not evidence): `supabase/migrations/20261120110100_legacy_account_commerce.sql`, `tests/database/marketing-legacy-link.sql`

- `LEG-01.01` [implementation] Disable the RPC until its identity contract is verified, or derive the linked email exclusively from a verified authenticated identity and enforce existing ownership.
- `LEG-01.02` [implementation] Use a secure challenge for linking an alternate email.
- `LEG-01.03` [implementation] Audit previous link events if the function was active.
- `LEG-01.04` [acceptance] Account A cannot link an email owned by B
- `LEG-01.05` [acceptance] changed/unverified/alternate email cases require the approved challenge
- `LEG-01.06` [acceptance] existing valid links remain intact.
- `LEG-01.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## LEG-02 | Separate Founding 100 reservation from entitlement activation (P1)

Where to start looking (pointers only, not evidence): `tests/database/marketing-legacy-link.sql`

- `LEG-02.01` [implementation] Separate reservation from entitlement activation.
- `LEG-02.02` [implementation] Require a verified provider event or an owner-authorized promotional grant with audit and eligibility rules.
- `LEG-02.03` [implementation] Decide the actual commercial policy before changing database behavior.
- `LEG-02.04` [acceptance] A normal reservation cannot activate a paid entitlement
- `LEG-02.05` [acceptance] verified grants are idempotent and auditable
- `LEG-02.06` [acceptance] capacity and duplicate reservation tests still pass.
- `LEG-02.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
