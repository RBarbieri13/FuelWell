# Lane 2 checklist: Sign-in and identity

Checklist text is verbatim from the 2026-11-20 board export. It carries no claim about whether an item is done.

## AUTH-01 | Validate safe internal return paths after password and OAuth sign-in (P1)

Where to start looking (pointers only, not evidence): `src/components/auth/native-oauth-bridge.ts`, `tests/auth-returns.spec.ts`

- `AUTH-01.01` [implementation] Create one safe internal return-path validator used by login, OAuth and callback.
- `AUTH-01.02` [implementation] Permit only approved relative application paths, reject protocol-relative paths, schemes, credentials/authority tricks, control characters and malformed encodings, and default to the dashboard.
- `AUTH-01.03` [implementation] Never rely on string concatenation as an origin check.
- `AUTH-01.04` [acceptance] Unsafe return targets are rejected in unit and browser tests
- `AUTH-01.05` [acceptance] valid app deep links still work after password and OAuth sign-in
- `AUTH-01.06` [acceptance] callback output always retains the approved origin.
- `AUTH-01.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## AUTH-02 | Complete password recovery with a new-password form (P1)

Where to start looking (pointers only, not evidence): `src/app/(auth)/callback/route.ts`, `tests/smoke.spec.ts`, `tests/unit/app-identity.test.ts`

- `AUTH-02.01` [implementation] Add a dedicated recovery completion route and validated new-password form using the provider-supported recovered session.
- `AUTH-02.02` [implementation] Restrict callback return paths, handle expired/reused links, and provide a safe retry.
- `AUTH-02.03` [implementation] Confirm the intended Supabase email template and allowed redirect URLs in staging.
- `AUTH-02.04` [acceptance] A dedicated test account completes request, email link, recovered session, new password, logout, and new-password login
- `AUTH-02.05` [acceptance] old/expired/reused links fail safely. No real prospects receive test emails.
- `AUTH-02.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-09 | Unify preview and authenticated identity across pages and APIs (P1)

Where to start looking (pointers only, not evidence): `src/app/api/coach/audit/route.ts`, `src/app/api/coach/turn/route.ts`, `src/lib/app-identity.ts`, `tests/unit/account-switch-isolation.test.ts`, `tests/unit/app-identity.test.ts`

- `DAT-09.01` [implementation] Resolve one authenticated-versus-preview mode centrally and use it consistently across server pages, client stores and APIs.
- `DAT-09.02` [implementation] Prefer real account data after real sign-in, or deliberately block real account mutations inside an explicitly separate sample-only environment.
- `DAT-09.03` [implementation] Label the selected mode truthfully.
- `DAT-09.04` [acceptance] An authenticated test user sees their own profile/targets on every route, and a sample reviewer never mutates a real account. Tests cover sign-in/out transitions on a preview-enabled host.
- `DAT-09.05` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-10 | Restrict preview host matching to exact approved hosts (P2)

Where to start looking (pointers only, not evidence): `src/lib/preview-session.ts`, `tests/unit/preview-session.test.ts`

- `SEC-10.01` [implementation] Parse and compare an exact allowed local hostname, account for port and IPv6 loopback explicitly, and make deployed preview opt-in through trusted configuration.
- `SEC-10.02` [implementation] Keep preview identity separate from authenticated identity.
- `SEC-10.03` [acceptance] Only the exact approved loopback hosts match locally
- `SEC-10.04` [acceptance] lookalike names fail
- `SEC-10.05` [acceptance] deployed preview requires explicit configuration
- `SEC-10.06` [acceptance] real account routes remain user authenticated.
- `SEC-10.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
