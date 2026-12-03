# Lane 4 checklist: Metering and paid inference

Checklist text is verbatim from the 2026-11-20 board export. It carries no claim about whether an item is done.

## SEC-02 | Protect the paid live-preflight inference probe (P1)

Where to start looking (pointers only, not evidence): `src/app/api/launch-preflight/route.ts`, `src/lib/live-launch-preflight.ts`, `tests/database/coach-metering.sh`, `tests/unit/launch-preflight-route.test.ts`, `tools/release/test-ios-candidate-ui.sh`

- `SEC-02.01` [implementation] Move the paid probe to an authenticated operator action or protected release job, preferably POST with explicit authorization, short timeout, throttling, and an auditable result.
- `SEC-02.02` [implementation] Leave public readiness endpoints passive and non-billable.
- `SEC-02.03` [implementation] Reuse a recent trusted probe result where appropriate.
- `SEC-02.04` [acceptance] Anonymous callers cannot reach the model client
- `SEC-02.05` [acceptance] repeated authorized probes are bounded
- `SEC-02.06` [acceptance] the release pipeline still verifies real inference through an operator-controlled path.
- `SEC-02.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-03 | Require account authorization and metering for photo inference (P1)

Where to start looking (pointers only, not evidence): `src/app/api/food/photo-estimate/route.ts`, `src/lib/coach/photo-network-limit.ts`, `supabase/migrations/20261120000200_photo_network_limit.sql`, `tests/database/coach-metering.sh`, `tests/unit/photo-estimate-route.test.ts`

- `SEC-03.01` [implementation] Require an authenticated account or a separately bounded deliberate demo policy, enforce request byte limits before expensive parsing, meter all image inference through the shared budget service, and apply account/IP throttles.
- `SEC-03.02` [implementation] Keep the kill switch until those checks are tested.
- `SEC-03.03` [acceptance] Anonymous inference is denied
- `SEC-03.04` [acceptance] disabled photo mode never calls a model
- `SEC-03.05` [acceptance] authenticated calls reserve and record spend
- `SEC-03.06` [acceptance] oversized requests fail early and safely.
- `SEC-03.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-04 | Make the Coach usage ledger server controlled (P1)

Where to start looking (pointers only, not evidence): `src/lib/coach/paid-usage.ts`, `supabase/migrations/20261118090000_coach_paid_usage.sql`, `tests/database/coach-metering.sh`, `tests/unit/paid-usage.test.ts`

- `SEC-04.01` [implementation] Make usage append-only through a server-owned narrowly scoped RPC or backend identity, with owner SELECT only.
- `SEC-04.02` [implementation] Add nonnegative constraints and immutable event identifiers.
- `SEC-04.03` [implementation] Do not put service-role credentials in a browser or iOS client.
- `SEC-04.04` [implementation] Preserve auditability when applying the migration.
- `SEC-04.05` [acceptance] User A cannot insert, update, or delete usage through its public client
- `SEC-04.06` [acceptance] authorized server usage succeeds
- `SEC-04.07` [acceptance] negative rows are rejected
- `SEC-04.08` [acceptance] the spend total cannot be reduced by user requests.
- `SEC-04.09` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-06 | Fail closed on metering errors and reserve concurrent spend (P1)

Where to start looking (pointers only, not evidence): `src/lib/coach/client-store.ts`, `src/lib/coach/paid-usage.ts`, `src/lib/food/photo-estimate.ts`, `supabase/migrations/20261118090000_coach_paid_usage.sql`, `tests/database/coach-metering.sh`, `tests/unit/paid-usage.test.ts`

- `SEC-06.01` [implementation] Fail closed or enter a clearly bounded non-paid mode when metering cannot be read.
- `SEC-06.02` [implementation] Reserve a conservative maximum per turn atomically, settle actual usage afterward, and release reservations on controlled failure.
- `SEC-06.03` [implementation] Include retry/idempotency keys and report metering-write failures separately.
- `SEC-06.04` [acceptance] Injected read/write failures do not permit unmetered inference
- `SEC-06.05` [acceptance] simultaneous requests cannot collectively reserve more than the allowance
- `SEC-06.06` [acceptance] retries do not double charge.
- `SEC-06.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## REL-03 | Separate configured readiness from verified live provider health (P1)

Where to start looking (pointers only, not evidence): `src/lib/launch-preflight.ts`, `src/lib/release-observations.ts`, `supabase/migrations/20261120121500_release_probe_observations.sql`, `tests/database/release-probes.sh`

- `REL-03.01` [implementation] Define explicit configuration, deployment, database, provider-probe, and workflow readiness states.
- `REL-03.02` [implementation] Store recent trusted probe outcomes durably with timestamps and expiry.
- `REL-03.03` [implementation] Reuse a common provider resolver across health endpoints, and display unknown as unknown.
- `REL-03.04` [implementation] Keep public health checks passive.
- `REL-03.05` [acceptance] Readiness explains exactly what was checked and when
- `REL-03.06` [acceptance] missing/stale evidence cannot yield a release-ready verdict
- `REL-03.07` [acceptance] a successful trusted probe is visible across workers without exposing credentials.
- `REL-03.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
