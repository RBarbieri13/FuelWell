# Lane 6 checklist: Marketing and Founders

Checklist text is verbatim from the 2026-11-20 board export. It carries no claim about whether an item is done.

## MKT-01 | Validate marketing signup payloads and handle malformed JSON safely (P2)

Where to start looking (pointers only, not evidence): `src/app/api/signup/route.ts`, `tests/unit/founders-signup.test.ts`

- `MKT-01.01` [implementation] Use a bounded object schema for signup and a shared safe JSON parser for API handlers.
- `MKT-01.02` [implementation] Validate string lengths, source values, and email shape before creating provider clients.
- `MKT-01.03` [implementation] Return stable 400 responses without raw internal exception details.
- `MKT-01.04` [acceptance] null, arrays, numeric strings, oversized fields, invalid JSON, and unexpected objects return controlled responses
- `MKT-01.05` [acceptance] ordinary signups remain compatible.
- `MKT-01.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## MKT-02 | Deduplicate and rate-limit founder welcome emails (P1)

Where to start looking (pointers only, not evidence): `docs/FOUNDERS-SIGNUP.md`, `tests/database/marketing-signup.sql`

- `MKT-02.01` [implementation] Validate first, apply measured rate limits and abuse protection, and send a welcome email only for a newly accepted signup or an explicitly rate-limited resend.
- `MKT-02.02` [implementation] Use an idempotent email job/outbox and record delivery outcome separately from signup success.
- `MKT-02.03` [acceptance] Duplicate requests do not resend
- `MKT-02.04` [acceptance] concurrent duplicates send at most once
- `MKT-02.05` [acceptance] limits cover both recipient and caller
- `MKT-02.06` [acceptance] no real email is sent in automated tests.
- `MKT-02.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## MKT-03 | Replace stale founder welcome dates and approve recipient settings (P2)

Where to start looking (pointers only, not evidence): `src/lib/email.ts`, `tests/unit/__snapshots__/founders-email.test.ts.snap`, `tests/unit/founders-email.test.ts`

- `MKT-03.01` [implementation] Have the founders approve current launch/campaign copy, centralize campaign dates, and test the generated email snapshot.
- `MKT-03.02` [implementation] Verify sender/reply/CC behavior through the approved test environment rather than sending live messages as an audit action.
- `MKT-03.03` [acceptance] Rendered HTML and text contain current approved copy and correct recipient handling
- `MKT-03.04` [acceptance] stale calendar promises are removed.
- `MKT-03.05` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
