# FuelWell board register · November 20, 2026

FuelWell 1.4.0, candidate `5c2ef45d101ad709450de6080d32479d3a9e0877`. The register reviews every actionable card in Robby’s export. The November 18 candidate `a810b4f` was the starting point. The export also contains the Start Here guide and six empty workflow cards. The original board had 91 checklists, including the guide.

Source changes and hosted acceptance are tracked separately. Verification uses synthetic local accounts and fixtures where indicated. See VERIFICATION.md in the bundle for final build and test results and explicit exclusions. The live board has not been edited.

## Before expanding alpha

1. Resolve repository visibility and confirm private access for collaborators and build services (GOV-01, OPS-01).
2. Rehearse the web migrations and exercise login, recovery, isolation, save/undo and deletion on two staging accounts (AUTH, DAT, SEC, PRV).
3. Require passing CI and record a budgeted provider check on the exact candidate (TST-01, TST-03, REL-03).
4. Validate the immutable hosted manifest, then bind and install the matching native build (REL-01, REL-02, REL-04, IOS-02).
5. Approve the health limits, food-data rights, retention and Founders terms for the features included in alpha (SEC-08, PRD-01, PRV-01, LEG, MKT).

The original checklist entries below describe what the consultant requested. The evidence and remaining acceptance fields give the current status.

## [P0] REL-01 · Restore verified immutable iOS release manifests

[Original card](https://trello.com/c/K6fDmfEK)

**Implementation.** The integrated build ties the schema-1 Vercel manifest to reviewed source. The candidate checker now explicitly requires schema 1. The native ReleaseBinding rejects mismatched start ports, deployment paths and manifest responses from a redirected URL. The rollback evidence fields and stop condition are in docs/RELEASE-RUNBOOK.md.

**Evidence.** Tests in tests/unit/release-manifest.test.ts and tests/unit/release-build-provenance.test.ts verify all six Vercel fields, 503 on missing/conflicting provenance and a separate Fly image schema. On Nov 20, the generated Vercel origin for dpl_9xQ5jCFR2qMbAH4jWmPxqZbr8Mwu, Vercel alias and Fly endpoint each returned FuelWell JSON 503/no-store. The Vercel deployment list contained no source SHA. Swift mismatch tests are in ios/FuelWellApp/Tests/ReleaseManifestTests.swift.

**Remaining acceptance.** Release owner must identify a known-good immutable rollback origin/build and obtain an approved candidate deployment whose manifest returns 200 and matches the exact provider record and native binary. Xcode/device testing and the live rollback target remain open.

**Consultant dependencies.** - REL-02 — Pin native release checkout to the approved candidate commit

**Consultant acceptance criterion.** Manifest HTTP 200 on the intended immutable origin; all six fields match the source and native binding; candidate gate rejects a deliberate mismatch; rollback target documented.

**Implementation checklist**

- Inspect the failing immutable deployment logs and metadata, identify the authoritative source SHA, and supply release metadata through a reproducible deployment process.
- Keep validation fail closed.
- If the existing immutable artifact cannot be repaired without redeployment, create a new immutable candidate and update the release evidence rather than fabricating the old identity.

**Acceptance and testing checklist**

- Manifest HTTP 200 on the intended immutable origin
- all six fields match the source and native binding
- candidate gate rejects a deliberate mismatch
- rollback target documented.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] AUTH-01 · Validate safe internal return paths after password and OAuth sign-in

[Original card](https://trello.com/c/9K1EFx1r)

**Implementation.** Password login, OAuth, native sign-in, middleware and the server callback share an app-path validator. The validator rejects malformed percent encodings and decoded control characters in query strings while preserving valid deep-link queries.

**Evidence.** Six Chromium navigation checks passed against a loopback provider fixture: three real password-form submissions and three intercepted OAuth authorization requests covered valid deep links, unapproved routes and malformed encodings. Unit tests cover callback origin and an existing session. See tests/auth-returns.spec.ts, src/components/auth/native-oauth-bridge.ts, identity-browser-final.log (first six cases) and identity-vitest.log.

**Remaining acceptance.** Robby must verify the successful provider-to-app round trip using the registered staging OAuth provider and dedicated test account.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Unsafe return targets are rejected in unit and browser tests; valid app deep links still work after password and OAuth sign-in; callback output always retains the approved origin.

**Implementation checklist**

- Create one safe internal return-path validator used by login, OAuth and callback.
- Permit only approved relative application paths, reject protocol-relative paths, schemes, credentials/authority tricks, control characters and malformed encodings, and default to the dashboard.
- Never rely on string concatenation as an origin check.

**Acceptance and testing checklist**

- Unsafe return targets are rejected in unit and browser tests
- valid app deep links still work after password and OAuth sign-in
- callback output always retains the approved origin.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] AUTH-02 · Complete password recovery with a new-password form

[Original card](https://trello.com/c/Fg9CeAen)

**Implementation.** The recovery callback returns a verified exchange to the dedicated password form. Failed or incomplete reset links now show a recovery-specific explanation and a direct retry, including when a previous session is still active. The password action rechecks the form owner's identity before updating.

**Evidence.** Unit tests passed for successful and expired callback exchanges, a previous session, retry routing and rejection after an account switch. On the compiled milestone, the Chromium smoke test followed an incomplete recovery link to the fresh reset form in 1.3s. See screening-preview.log, src/app/(auth)/callback/route.ts, tests/smoke.spec.ts and tests/unit/app-identity.test.ts.

**Remaining acceptance.** Robby must confirm the hosted template and allowed redirect, then verify the email, new password, logout/login and old, expired and reused links for a dedicated staging account.

**Consultant dependencies.** - AUTH-01 — Validate safe internal return paths after password and OAuth sign-in

**Consultant acceptance criterion.** A dedicated test account completes request, email link, recovered session, new password, logout, and new-password login; old/expired/reused links fail safely. No real prospects receive test emails.

**Implementation checklist**

- Add a dedicated recovery completion route and validated new-password form using the provider-supported recovered session.
- Restrict callback return paths, handle expired/reused links, and provide a safe retry.
- Confirm the intended Supabase email template and allowed redirect URLs in staging.

**Acceptance and testing checklist**

- A dedicated test account completes request, email link, recovered session, new password, logout, and new-password login
- old/expired/reused links fail safely. No real prospects receive test emails.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] DAT-01 · Scope and restore goals integrations and meal plans per user

[Original card](https://trello.com/c/CZYtCcwl)

**Implementation.** Weekly plans and goal/integration state follow account and calendar transitions. Only an explicit preview receives sample meals. Creating a real starter plan marks suggested meals as planned. Goals and provider summaries commit atomically. Clearing account state leaves an empty plan.

**Evidence.** src/lib/use-meal-plan.ts, goal-context-sync.tsx and 20261120001500_goal_context_transactions.sql. Local signed-in/preview/expired-session mocks cover account switches, stale replies, server hydration and network failures in tests/unit/use-meal-plan.test.ts, use-goal-context-store.test.ts and account-switch-isolation.test.ts. PostgreSQL tests/database/account-isolation.sql exercises synthetic user-scoped plans.

**Remaining acceptance.** Two real staging logins in one browser and an independent new-device restore still require staging credentials.

**Consultant dependencies.** - DAT-09 — Unify preview and authenticated identity across pages and APIs
- DAT-04 — Reconcile native and web migration trees against staging

**Consultant acceptance criterion.** Two users on one browser never share goals/plans; a new browser restores the same real plan; a new user sees no invented logged meals; network failure is shown as unavailable, not substituted with sample progress.

**Implementation checklist**

- Introduce user-scoped state lifecycles and an explicit preview-only seed.
- Persist meal planning in a real per-user data model, hydrate goals/integrations from the server, and make an empty real account genuinely empty.
- Clear and reinitialize all stores on account/date changes.

**Acceptance and testing checklist**

- Two users on one browser never share goals/plans
- a new browser restores the same real plan
- a new user sees no invented logged meals
- network failure is shown as unavailable, not substituted with sample progress.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] DAT-02 · Build signed-in Coach context from authoritative server data

[Original card](https://trello.com/c/ddolD8ba)

**Implementation.** Signed-in turns rebuild the active account’s day from its repositories and use persisted chat history. Added bounded preview records, meal-total consistency, validated attachment types and sizes, derived preview guidance, and date-labelled memory that replaces stale current facts.

**Evidence.** src/lib/coach/server-snapshot.ts, preview-snapshot.ts and knowledge.ts; src/app/api/coach/turn/route.ts; tests/unit/coach-server-snapshot.test.ts, coach-preview-snapshot.test.ts, coach-knowledge.test.ts, coach-turn-confirmation.test.ts.

**Remaining acceptance.** A hosted two-account rehearsal with actual staging records is pending.

**Consultant dependencies.** - DAT-09 — Unify preview and authenticated identity across pages and APIs
- SEC-09 — Isolate Coach chat caches across browser accounts

**Consultant acceptance criterion.** Server context reflects actual account records when the browser sends contradictory data; malformed snapshots fail safely; two profiles produce distinct context based on their real records.

**Implementation checklist**

- For signed-in turns, load the minimum authoritative context on the server and explicitly merge allowed transient input.
- Define a complete bounded snapshot schema for preview and any client hints, including totals consistency and attachment limits.
- Track provenance and avoid persisting unknown or stale facts as verified history.

**Acceptance and testing checklist**

- Server context reflects actual account records when the browser sends contradictory data
- malformed snapshots fail safely
- two profiles produce distinct context based on their real records.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] DAT-03 · Make multi-step saves atomic and acknowledge committed results

[Original card](https://trello.com/c/92s2bQtZ)

**Implementation.** Meal, workout and grocery writes run through one PostgreSQL operation with rollback, revision conflicts and request receipts. Ordinary Coach mutations, workout state, derived goal context, undo and audit commit together. Authenticated clients refresh committed data with reads. Goal/history and integration/account writes also use transactions.

**Evidence.** 20261120001300_log_transactions.sql, 20261120001400_coach_tool_transactions.sql, src/lib/log-transaction.ts and src/lib/coach/client-store.ts. Disposable PostgreSQL tests/database/log-transactions.sql, log-transaction-race.sh and coach-confirmation-race.sh verify failure rollback, replay and competing edits. tests/unit/coach-turn-confirmation.test.ts checks no success or mutation after failed storage.

**Remaining acceptance.** Managed Supabase Data API, staging acceptance and device UI still need live validation.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging

**Consultant acceptance criterion.** Injected failures between writes preserve the previous valid state; two concurrent edits have a defined conflict outcome; final success is emitted only after the committed result is known.

**Implementation checklist**

- Move multi-row invariants into transactional RPCs, add optimistic concurrency/version checks, and define a single authoritative persistence owner per mutation.
- Stream provisional UI separately from committed acknowledgments.
- Make durable failure visible and retryable with idempotency keys.

**Acceptance and testing checklist**

- Injected failures between writes preserve the previous valid state
- two concurrent edits have a defined conflict outcome
- final success is emitted only after the committed result is known.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] DAT-04 · Reconcile native and web migration trees against staging

[Original card](https://trello.com/c/ITB1dCGt)

**Implementation.** Moved native prototype SQL outside automatic migration discovery, corrected the historical deployment guidance and documented environment ownership. The web runner checks existing column shapes, recognizes both spellings of its renamed migration and rolls back a schema change when a ledger version conflicts.

**Evidence.** An isolated PostgreSQL 17 runner test passed repeated apply, historical-alias lookup, collision rollback and refusal of the known native Coach shape. Local clean and prior-web-candidate upgrade schema dumps matched and retained a synthetic grocery row. See ios/supabase/archive/README.md, tools/supabase/check-web-lineage.sql, lineage-guard.log and the database verification logs.

**Remaining acceptance.** Robby must compare the actual staging ledger, schema and permissions and check the live application's queries with two test accounts. Any repair for a mixed hosted schema must be based on that inventory.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** A fresh database and an upgrade database both reach the same expected schema; all app queries succeed; migration ledger and environment mapping are documented; conflicting trees cannot be applied accidentally.

**Implementation checklist**

- Identify each tree’s intended target, choose a canonical migration chain for the shipping web-first product, and compare it with staging introspection.
- Write explicit additive repair migrations where needed.
- Mark historical native migrations as archival or separate-target only; never drop production tables as an initial repair.

**Acceptance and testing checklist**

- A fresh database and an upgrade database both reach the same expected schema
- all app queries succeed
- migration ledger and environment mapping are documented
- conflicting trees cannot be applied accidentally.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] DAT-07 · Fix local calendar dates and open-tab day rollover

[Original card](https://trello.com/c/b2czdiD9)

**Implementation.** The device IANA time zone defines the business day. Server-rendered summaries, day-log APIs, Coach and client stores share local dates and exclusive UTC day boundaries. Mounted stores refresh at local midnight and on return to the tab, account changes and travel.

**Evidence.** src/lib/calendar-day.ts, server-calendar-day.ts and src/components/calendar-day-sync.tsx. tests/unit/calendar-day.test.ts covers Chicago evening, UTC midnight, DST transitions, a different travel zone, midnight timers and resume. tests/database/log-transactions.sql saves a Chicago evening meal under its local date.

**Remaining acceptance.** The business-date policy is assumed to follow the device zone. Device travel and staging use across local midnight still require acceptance.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging

**Consultant acceptance criterion.** Tests cover Chicago evening, UTC midnight, local midnight, daylight-saving transitions, travel, and a continuously open tab; all surfaces reconcile the same day.

**Implementation checklist**

- Define a user time-zone-aware business date, pass it consistently through UI/API/repositories, and recalculate stores on rollover, visibility regain, and date navigation.
- Convert local day bounds into UTC instants deliberately rather than treating a local label as UTC midnight.

**Acceptance and testing checklist**

- Tests cover Chicago evening, UTC midnight, local midnight, daylight-saving transitions, travel, and a continuously open tab
- all surfaces reconcile the same day.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] DAT-09 · Unify preview and authenticated identity across pages and APIs

[Original card](https://trello.com/c/Z9o7knIr)

**Implementation.** Preview-capable Coach endpoints, auth forms and signed-in app pages use one authenticated-first identity resolver. A provider lookup failure on the Coach endpoints returns a retryable failure instead of selecting sample identity. Owner-bound mutations and browser storage scopes remain in place.

**Evidence.** Local tests verified authenticated user precedence, signed-out preview, lookup failure, changed-owner write rejection and storage isolation. See src/lib/app-identity.ts, src/app/api/coach/turn/route.ts, src/app/api/coach/audit/route.ts, tests/unit/app-identity.test.ts, tests/unit/account-switch-isolation.test.ts and identity-vitest.log.

**Remaining acceptance.** Robby must verify sign-in, sign-out, profile and target consistency across the deployed app and Coach using isolated staging accounts on a preview-enabled origin.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** An authenticated test user sees their own profile/targets on every route, and a sample reviewer never mutates a real account. Tests cover sign-in/out transitions on a preview-enabled host.

**Implementation checklist**

- Resolve one authenticated-versus-preview mode centrally and use it consistently across server pages, client stores and APIs.
- Prefer real account data after real sign-in, or deliberately block real account mutations inside an explicitly separate sample-only environment.
- Label the selected mode truthfully.

**Acceptance and testing checklist**

- An authenticated test user sees their own profile/targets on every route, and a sample reviewer never mutates a real account. Tests cover sign-in/out transitions on a preview-enabled host.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] GOV-01 · Make the product repository private and verify integration access

[Original card](https://trello.com/c/cpj3MPyu)

**Implementation.** Prepared an owner decision and integration checklist for the exact repository visibility change. Source and the audit handoff are held privately for review.

**Evidence.** GitHub on November 20 reported RBarbieri13/FuelWell public with connected owner-level administration. The main and release tips matched the two integrated histories. visibility-proposal.md records the GitHub, Fly, Vercel, dashboard, and iOS integration checks. The November 18 offline scan covered historical revisions and reported no apparent privileged credential under its rules.

**Remaining acceptance.** Robby must approve and make the visibility change or explicitly authorize it. Confirm the named collaborator roster and source integrations, then observe denied anonymous access and permitted collaborator access. Historical provider logs and external copies remain unverified.

**Consultant dependencies.** - OPS-01 — Support private GitHub source access in the build dashboard
OPS-01 is a transition integration check, not a reason to keep proprietary source public indefinitely.

**Consultant acceptance criterion.** Unauthenticated repository access is denied; invited collaborators and required deployment integrations retain access; no application secrets are moved to client code; evidence of the owner action is recorded.

**Implementation checklist**

- Have the owner change visibility to private after checking authorized collaborators and deployment integrations.
- Keep this audit and any security detail out of public commits or issues.
- Review reachable history, artifacts, and logs with secret-scanning tools; rotate any credentials actually found to have been exposed.
- See the separate repository risk memo.

**Acceptance and testing checklist**

- Unauthenticated repository access is denied
- invited collaborators and required deployment integrations retain access
- no application secrets are moved to client code
- evidence of the owner action is recorded.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] LEG-01 · Verify and secure legacy marketing-account email linkage

[Original card](https://trello.com/c/NpDjRHfH)

**Implementation.** The canonical conditional migration supabase/migrations/20261120110100_legacy_account_commerce.sql checks auth.users for a current confirmed email with no pending change, scopes reads to linked owners, and guards existing ownership during concurrent linking. Verified Auth email changes supply the challenge for alternate addresses.

**Evidence.** PostgreSQL 17 disposable archived-native fixture tests/database/marketing-legacy-link.sql passed for normalized valid links, a different address, a pending change, unconfirmed identity and an existing conflicting owner. Clean and upgrade replay passed.

**Remaining acceptance.** Confirm the deployed functions and Auth configuration in staging, owner acceptance of the linking policy, and audit historical linkage if the legacy function was active.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging

**Consultant acceptance criterion.** Account A cannot link an email owned by B; changed/unverified/alternate email cases require the approved challenge; existing valid links remain intact.

**Implementation checklist**

- Disable the RPC until its identity contract is verified, or derive the linked email exclusively from a verified authenticated identity and enforce existing ownership.
- Use a secure challenge for linking an alternate email.
- Audit previous link events if the function was active.

**Acceptance and testing checklist**

- Account A cannot link an email owned by B
- changed/unverified/alternate email cases require the approved challenge
- existing valid links remain intact.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] LEG-02 · Separate Founding 100 reservation from entitlement activation

[Original card](https://trello.com/c/G6Z3rxbE)

**Implementation.** The forward migration 20261120110100_legacy_account_commerce.sql reserves one position per confirmed account without changing its entitlement. Service-only grants deduplicate by provider, environment and event identity, record sandbox events without activating access, and reject manual grants pending an approved policy.

**Evidence.** Disposable PostgreSQL 17 tests/database/marketing-legacy-link.sql exercises duplicate reservations, capacity 100, no entitlement from reservation, and two identical trusted fixture grants producing one event and entitlement.

**Remaining acceptance.** Founders must approve paid/promotion rules and product identifiers. Verify upstream signature or receipt validation with the real commerce provider in staging and review historic manual entitlements. Local ledger tests simulate an already-validated event.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging

**Consultant acceptance criterion.** A normal reservation cannot activate a paid entitlement; verified grants are idempotent and auditable; capacity and duplicate reservation tests still pass.

**Implementation checklist**

- Separate reservation from entitlement activation.
- Require a verified provider event or an owner-authorized promotional grant with audit and eligibility rules.
- Decide the actual commercial policy before changing database behavior.

**Acceptance and testing checklist**

- A normal reservation cannot activate a paid entitlement
- verified grants are idempotent and auditable
- capacity and duplicate reservation tests still pass.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] MKT-02 · Deduplicate and rate-limit founder welcome emails

[Original card](https://trello.com/c/2EUKUroF)

**Implementation.** 20261120110000_marketing_signup_delivery.sql atomically throttles by hashed trusted caller and normalized recipient, stores a unique welcome job with the accepted signup and revokes direct guest capture. The route records the provider outcome separately using one idempotency key per job. docs/FOUNDERS-SIGNUP.md documents quotas and reconciliation.

**Evidence.** Local PostgreSQL 17 tests/database/marketing-signup.sql and marketing-welcome-race.sh validate independent quotas and exactly one welcome claim across concurrent database connections. Mocked signup and delivery tests verify one send, rate-limit responses and durable signup after delivery failure.

**Remaining acceptance.** Validate trusted ingress and threshold suitability on the selected hosting platform, and provider delivery in owner-approved staging. Pending/failed jobs require operator reconciliation. No live messages sent.

**Consultant dependencies.** - MKT-01 — Validate marketing signup payloads and handle malformed JSON safely

**Consultant acceptance criterion.** Duplicate requests do not resend; concurrent duplicates send at most once; limits cover both recipient and caller; no real email is sent in automated tests.

**Implementation checklist**

- Validate first, apply measured rate limits and abuse protection, and send a welcome email only for a newly accepted signup or an explicitly rate-limited resend.
- Use an idempotent email job/outbox and record delivery outcome separately from signup success.

**Acceptance and testing checklist**

- Duplicate requests do not resend
- concurrent duplicates send at most once
- limits cover both recipient and caller
- no real email is sent in automated tests.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] PRV-01 · Implement supported export deletion and retention workflows

[Original card](https://trello.com/c/nIgEWbfF)

**Implementation.** The signed-in JSON export paginates records, includes saved account state, stored private workout drafts, owner-linked legacy membership records and one-hour private file links. Confirmed deletion removes bytes through the Storage API then calls a service-only SQL finalizer that checks the nonce, surviving objects and row ownership. Concurrent authenticated uploads serialize with account removal. Settings clears the confirmed owner's caches. Retention boundaries and retry steps are documented in docs/ACCOUNT-DATA-LIFECYCLE.md and on /privacy.

**Evidence.** Disposable PostgreSQL 17 tests/database/account-storage-lifecycle.sql covers two-owner isolation, pending storage preventing finalization, scoped workout-draft export, draft/receipt cascade cleanup and stale JWTs after deletion. Mocked route/storage tests cover export over 1,100 rows, file links, auth, replay, partial removal retry and cache cleanup. Seven focused Vitest files passed 48 tests.

**Remaining acceptance.** Run both hosted staging accounts through signed-link download, Storage byte removal, retry and cache checks. Confirm provider backup/log retention, separately held marketing data, monitoring, support ownership and privacy review. No actual provider account was deleted.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging
- SEC-09 — Isolate Coach chat caches across browser accounts

**Consultant acceptance criterion.** A dedicated staging user can export and request deletion through the documented route; object cleanup and cache invalidation are checked; failure/retry cases do not leave falsely completed requests; published promises match reality.

**Implementation checklist**

- Implement and test an authorized export/delete process, or establish a real monitored manual support process with honest UI/copy while implementation proceeds.
- Reconcile disclosures with actual provider data flows and retention.
- Obtain appropriate privacy review rather than claiming compliance from code alone.

**Acceptance and testing checklist**

- A dedicated staging user can export and request deletion through the documented route
- object cleanup and cache invalidation are checked
- failure/retry cases do not leave falsely completed requests
- published promises match reality.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] REL-02 · Pin native release checkout to the approved candidate commit

[Original card](https://trello.com/c/AIrk4ZPo)

**Implementation.** .github/workflows/ios-testflight.yml validates a full SHA, checks out that SHA and requires both an origin-branch ancestor and matching HEAD before any build. ios/fastlane/Fastfile also guards direct native beta builds against a dirty/mismatched checkout, writes the actual uploaded build number and provenance receipt, and CI preserves it.

**Evidence.** tests/unit/release-build-provenance.test.ts executes the workflow's checkout gate on a temporary Git repository and passes the bound SHA, rejects the mismatching dispatch checkout and rejects an unreferenced commit. tests/unit/ci-release-gates.test.ts checks sequencing and wiring. Static source preserves the App Store What to Test provenance markers.

**Remaining acceptance.** No signing, native build, upload or GitHub dispatch occurred. Map an authorized real workflow receipt to the processed App Store Connect build before closing its upload-evidence criterion.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** A deliberate dispatch-ref/candidate mismatch either builds the approved candidate source or fails before build; uploaded build evidence records immutable source and deployment identities.

**Implementation checklist**

- Pin checkout to the approved candidate SHA, validate input format and repository membership, and assert git rev-parse HEAD before testing/building.
- Record both web and native provenance if intentionally different, with a documented compatibility contract.

**Acceptance and testing checklist**

- A deliberate dispatch-ref/candidate mismatch either builds the approved candidate source or fails before build
- uploaded build evidence records immutable source and deployment identities.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] REL-03 · Separate configured readiness from verified live provider health

[Original card](https://trello.com/c/4FBU2X6W)

**Implementation.** src/lib/launch-preflight.ts distinguishes static configuration and deployment binding. src/lib/release-observations.ts, the passive health routes and supabase/migrations/20261120121500_release_probe_observations.sql store recent server-only database/provider results by actual deployment, SHA and selected provider. Only an authenticated operator can run a paid probe and attest its completed candidate workflow. Freshness expires after two hours. The shell gate attests after its browser and simulator journeys.

**Evidence.** Focused Vitest covers authorization, missing/stale/future observations, configuration versus live status, deferred calls and sanitized failures. Using fresh local PostgreSQL 17 and tests/database/release-probes.sh, one session wrote a successful observation, a second read and attested it, and neither browser role had observation-table privileges. No paid provider calls were run.

**Remaining acceptance.** Database owner applies the reviewed migration to approved staging and configures release operator and paid budget. Run the trusted probe and verify the resulting passive HTTP health report from another hosted worker, its expiry and the completed candidate workflow.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Readiness explains exactly what was checked and when; missing/stale evidence cannot yield a release-ready verdict; a successful trusted probe is visible across workers without exposing credentials.

**Implementation checklist**

- Define explicit configuration, deployment, database, provider-probe, and workflow readiness states.
- Store recent trusted probe outcomes durably with timestamps and expiry.
- Reuse a common provider resolver across health endpoints, and display unknown as unknown.
- Keep public health checks passive.

**Acceptance and testing checklist**

- Readiness explains exactly what was checked and when
- missing/stale evidence cannot yield a release-ready verdict
- a successful trusted probe is visible across workers without exposing credentials.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] REL-04 · Establish the newest installable TestFlight build and source provenance

[Original card](https://trello.com/c/J6tjHdo1)

**Implementation.** docs/RELEASE-RUNBOOK.md records the dated release observations and exact App Store Connect/test-device provenance fields. New CI beta uploads will archive ios/build/reports/testflight-upload.json with the resolved build number, upload time, commit, immutable deployment and workflow IDs.

**Evidence.** Apple's historical invitation identifies 1.4.0 (202608120749) on August 12. The August 12 workflow was cancelled; the July 16 workflow succeeded. Neither run nor invitation establishes a current installation. Direct evidence links are in the release register.

**Remaining acceptance.** App Store Connect read access and an authorized tester device are needed to identify the newest processed, unexpired, group-assigned build and verify its fresh installation, shell binding, SHA and deployment. No upload, expiry or distribution was performed.

**Consultant dependencies.** - REL-01 — Restore verified immutable iOS release manifests
- REL-02 — Pin native release checkout to the approved candidate commit
- REL-03 — Separate configured readiness from verified live provider health

**Consultant acceptance criterion.** A tester-installable build has a complete provenance row and matches the intended candidate; uncertainty is removed through provider evidence rather than inferred from CI status.

**Implementation checklist**

- Inspect App Store Connect build processing and tester groups with read-only access.
- Record build/version, upload date, source SHA, immutable deployment ID and origin, and test device installation evidence.
- Do not upload, expire, or redistribute builds as part of read-only inspection.

**Acceptance and testing checklist**

- A tester-installable build has a complete provenance row and matches the intended candidate
- uncertainty is removed through provider evidence rather than inferred from CI status.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-01 · Triage and upgrade vulnerable production dependencies

[Original card](https://trello.com/c/Pe429xHN)

**Implementation.** Mapped all 16 original high/critical root package entries and their advisories to removed or updated lock resolutions. Root web CLI is absent from production. Targeted independent fixes also address the dashboard and offline PDF high/critical entries.

**Evidence.** docs/DEPENDENCY-REVIEW.md; November 20 npm audit --omit=dev and full audit returned zero root advisories; dashboard full audit zero; PDF zero high/critical (two low and one moderate). nov20-root-production-audit.json; nov20-root-full-audit.json; nov20-build-dashboard-final-audit.json; nov20-pdf-final-audit.json.

**Remaining acceptance.** Verify reviewed artifact versions and run real authenticated staging and installed-device tests before closing release acceptance. PDF tooling retains the documented lower-severity transitive entries.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Advisory register includes applicability and disposition for every critical/high entry; targeted upgrades pass unit, build, authenticated regressions, and mobile checks; production artifact uses the reviewed lockfile.

**Implementation checklist**

- Triage each advisory against the actual deployment, then upgrade Next.js and compatible dependencies on an isolated branch.
- Remove or relocate CLI-only packages from production declarations where practical.
- Use explicit reviewed upgrades and regenerate the authoritative lockfile; do not apply a blanket force fix.
- Re-run all gates and verify the deployed version.

**Acceptance and testing checklist**

- Advisory register includes applicability and disposition for every critical/high entry
- targeted upgrades pass unit, build, authenticated regressions, and mobile checks
- production artifact uses the reviewed lockfile.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-02 · Protect the paid live-preflight inference probe

[Original card](https://trello.com/c/xhePbbc4)

**Implementation.** Public GET is passive. Live POST requires the operator secret or designated verified bearer, a bounded model request and shared paid reservation. Release tooling records trusted observations and consumes the operator path.

**Evidence.** src/app/api/launch-preflight/route.ts, src/lib/live-launch-preflight.ts, tools/release/test-ios-candidate-ui.sh, tests/unit/launch-preflight-route.test.ts and live-launch-preflight.test.ts; tests/database/coach-metering.sh.

**Remaining acceptance.** No paid inference or release operator session was used. Actual candidate probe and pipeline attestation require the designated billing account and provider.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Anonymous callers cannot reach the model client; repeated authorized probes are bounded; the release pipeline still verifies real inference through an operator-controlled path.

**Implementation checklist**

- Move the paid probe to an authenticated operator action or protected release job, preferably POST with explicit authorization, short timeout, throttling, and an auditable result.
- Leave public readiness endpoints passive and non-billable.
- Reuse a recent trusted probe result where appropriate.

**Acceptance and testing checklist**

- Anonymous callers cannot reach the model client
- repeated authorized probes are bounded
- the release pipeline still verifies real inference through an operator-controlled path.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-03 · Require account authorization and metering for photo inference

[Original card](https://trello.com/c/3KSYPGjN)

**Implementation.** Paid image analysis authenticates, bounds request bytes before parsing, and reserves/settles usage. Added a durable per-network throttle using a keyed digest of the trusted ingress address, on top of existing account/plan throttles. Missing network or provider prerequisites fail closed.

**Evidence.** src/app/api/food/photo-estimate/route.ts; src/lib/coach/photo-network-limit.ts; supabase/migrations/20261120000200_photo_network_limit.sql; tests/unit/photo-estimate-route.test.ts and photo-estimate.test.ts; tests/database/coach-metering.sh.

**Remaining acceptance.** Enable only after staging has a reverse proxy that replaces the configured address header, secret, entitlements and tariffs; real provider billing and ingress behavior await staging.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Anonymous inference is denied; disabled photo mode never calls a model; authenticated calls reserve and record spend; oversized requests fail early and safely.

**Implementation checklist**

- Require an authenticated account or a separately bounded deliberate demo policy, enforce request byte limits before expensive parsing, meter all image inference through the shared budget service, and apply account/IP throttles.
- Keep the kill switch until those checks are tested.

**Acceptance and testing checklist**

- Anonymous inference is denied
- disabled photo mode never calls a model
- authenticated calls reserve and record spend
- oversized requests fail early and safely.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-04 · Make the Coach usage ledger server controlled

[Original card](https://trello.com/c/uLH62V4C)

**Implementation.** The database restricts ledger reads to the owner and writes to the service. Nonnegative accounting fields, UUID events and unique reservation settlements prevent clients from reducing spend.

**Evidence.** supabase/migrations/20261118090000_coach_paid_usage.sql; src/lib/coach/paid-usage.ts; tests/database/coach-metering.sh; tests/unit/paid-usage.test.ts.

**Remaining acceptance.** Hosted Supabase grants, owner-select behavior through its Data API and historical row quality still require staging verification.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging

**Consultant acceptance criterion.** User A cannot insert, update, or delete usage through its public client; authorized server usage succeeds; negative rows are rejected; the spend total cannot be reduced by user requests.

**Implementation checklist**

- Make usage append-only through a server-owned narrowly scoped RPC or backend identity, with owner SELECT only.
- Add nonnegative constraints and immutable event identifiers.
- Do not put service-role credentials in a browser or iOS client.
- Preserve auditability when applying the migration.

**Acceptance and testing checklist**

- User A cannot insert, update, or delete usage through its public client
- authorized server usage succeeds
- negative rows are rejected
- the spend total cannot be reduced by user requests.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-05 · Make Coach audit records append only and tamper resistant

[Original card](https://trello.com/c/8hy4EGAK)

**Implementation.** Audits are owner-readable and server append-only. Added a server-issued correlation ID for turn activity and atomic RPC writes. The activity endpoint reports failed reads and falls back to the event ID for historical records. Retention follows account lifetime and authorized cascading deletion.

**Evidence.** src/lib/coach/persistence.ts and atomic-confirmation.ts; src/app/api/coach/audit/route.ts; supabase/migrations/20261120000100_goal_target_policy.sql; tests/database/coach-confirmations.sql and coach-metering.sh.

**Remaining acceptance.** Staging Data API and authorized deletion rehearsal remain unverified; prior events have independent event IDs rather than historical turn grouping.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging

**Consultant acceptance criterion.** Normal users can read their own permitted activity but cannot rewrite it; audit events have actor, action, outcome, correlation ID, and timestamp; tampering attempts fail in staging.

**Implementation checklist**

- Use append-only server-controlled writes, owner-readable views or policies, and a documented retention model.
- Restrict update/delete privileges and provide any legally or product-required deletion through an intentional authorized workflow rather than arbitrary row editing.

**Acceptance and testing checklist**

- Normal users can read their own permitted activity but cannot rewrite it
- audit events have actor, action, outcome, correlation ID, and timestamp
- tampering attempts fail in staging.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-06 · Fail closed on metering errors and reserve concurrent spend

[Original card](https://trello.com/c/QppkF7qq)

**Implementation.** Plan/member locks and immutable provider-attempt holds gate spend before dispatch. Settlement charges once, accounting failures stop further output and ambiguous failures keep their hold. Chat retries and photo submissions use stable scoped reservation IDs to prevent a second dispatch against the same HTTP request.

**Evidence.** src/lib/coach/paid-usage.ts; src/lib/coach/client-store.ts; src/lib/food/photo-estimate.ts; supabase/migrations/20261118090000_coach_paid_usage.sql; tests/unit/paid-usage.test.ts; tests/database/coach-metering.sh.

**Remaining acceptance.** A real provider tariff/usage reconciliation is pending. Uncertain dispatched attempts deliberately retain the ceiling up to 24 hours; no live cost test was performed.

**Consultant dependencies.** - SEC-04 — Make the Coach usage ledger server controlled
- SEC-02 — Protect the paid live-preflight inference probe
- SEC-03 — Require account authorization and metering for photo inference

**Consultant acceptance criterion.** Injected read/write failures do not permit unmetered inference; simultaneous requests cannot collectively reserve more than the allowance; retries do not double charge.

**Implementation checklist**

- Fail closed or enter a clearly bounded non-paid mode when metering cannot be read.
- Reserve a conservative maximum per turn atomically, settle actual usage afterward, and release reservations on controlled failure.
- Include retry/idempotency keys and report metering-write failures separately.

**Acceptance and testing checklist**

- Injected read/write failures do not permit unmetered inference
- simultaneous requests cannot collectively reserve more than the allowance
- retries do not double charge.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-07 · Enforce server-bound confirmation for destructive Coach actions

[Original card](https://trello.com/c/seygH1Qo)

**Implementation.** High-impact Coach tools use signed, single-use, expiring tokens bound to session, owner, conversation, arguments, target state and revision. The database commits the action and audit outcome atomically and rejects concurrent replays.

**Evidence.** src/lib/coach/confirmation.ts and atomic-confirmation.ts; src/app/api/coach/turn/route.ts; tests/unit/coach-confirmation-scope.test.ts and coach-turn-confirmation.test.ts; tests/database/coach-confirmations.sql and coach-confirmation-race.sh.

**Remaining acceptance.** Live user-session and deployed RPC behavior await two-account staging.

**Consultant dependencies.** - DAT-02 — Build signed-in Coach context from authoritative server data

**Consultant acceptance criterion.** Missing, foreign, expired, replayed, or altered confirmation tokens cannot mutate state; one valid approval executes exactly once and leaves a durable outcome.

**Implementation checklist**

- Represent high-impact pending actions on the server, bind them to authenticated user, conversation, exact arguments and expiry, and require a single-use token on confirmation.
- Separate ordinary card actions from confirmed destructive actions.
- Continue to enforce ownership through repositories and RLS.

**Acceptance and testing checklist**

- Missing, foreign, expired, replayed, or altered confirmation tokens cannot mutate state
- one valid approval executes exactly once and leaves a durable outcome.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-08 · Unify goal limits and confirm high-impact target changes

[Original card](https://trello.com/c/xHhDEGYc)

**Implementation.** Unified existing app limits across onboarding, settings, goal tools, server persistence and DB checks. Partial changes must satisfy the full plan. Approval text states fields and values. Activity adjustments stay within the ceiling and remain separate from the saved goal.

**Evidence.** src/lib/goal-target-policy.ts, macros.ts, goal-context.ts and coach/tools/goal-tools.ts; supabase/migrations/20261120000100_goal_target_policy.sql; tests/unit/goal-target-policy.test.ts; tests/database/coach-confirmations.sql.

**Remaining acceptance.** Applied the existing product range of 1,200–7,000 kcal; founder/qualified clinical approval and review of historical values remain open. New checks are NOT VALID for historical rows.

**Consultant dependencies.** - SEC-07 — Enforce server-bound confirmation for destructive Coach actions

**Consultant acceptance criterion.** All entry points share the same approved limits; contradictory targets are rejected; high-impact changes require a reviewable approval; boundary tests cover unsafe edge combinations.

**Implementation checklist**

- Create one approved target policy used by onboarding, settings, tools, and persistence.
- Require explicit server-bound confirmation for high-impact target changes.
- Validate floor <= target <= ceiling and relevant profile constraints, with professional product/clinical review of the policy itself.

**Acceptance and testing checklist**

- All entry points share the same approved limits
- contradictory targets are rejected
- high-impact changes require a reviewable approval
- boundary tests cover unsafe edge combinations.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] SEC-09 · Isolate Coach chat caches across browser accounts

[Original card](https://trello.com/c/rBU6ybVB)

**Implementation.** Authenticated chat only hydrates from owner-checked server history. Failed/empty responses and identity changes clear state, retries, queued mutations and in-flight work. Preview chat now uses tab session storage and discards the former persistent preview/unscoped key.

**Evidence.** src/lib/coach/client-store.ts and chat-storage.ts; tests/unit/coach-client-store.test.ts, profile-preferences.test.ts and authenticated-storage-authority.test.ts; tests/coach.spec.ts and grocery-mobile.spec.ts preview fixtures.

**Remaining acceptance.** A→logout→B and expired-session transitions with two real staging accounts remain pending.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** A->logout->B and A->expired session->B tests show no A content, including when B has no messages or the history request fails; preview history remains isolated.

**Implementation checklist**

- Scope caches by authenticated user and by preview session, make an empty authenticated history authoritative, clear sensitive in-memory state on identity changes, and avoid showing cached account data before identity resolution.
- Apply the same principle to retry and history-error handling.

**Acceptance and testing checklist**

- A->logout->B and A->expired session->B tests show no A content, including when B has no messages or the history request fails
- preview history remains isolated.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P1] TST-01 · Add required web pull-request quality checks

[Original card](https://trello.com/c/3fvOOnVs)

**Implementation.** Root Web CI gates each PR on lint, types, unit, clean database, build, dependency audits, and separately selected credential-free preview, mocked Coach and compact browser checks. A manual staging environment job checks the dedicated account.

**Evidence.** .github/workflows/root-web-ci.yml; .github/workflows/web-staging.yml; docs/WEB-VERIFICATION.md; qa-staging-blocked.log confirms a missing account returns BLOCKED with a nonzero exit.

**Remaining acceptance.** Owner must configure trusted branches, required PR status checks, staging secrets and reviewers and demonstrate a green PR and a failing required check on GitHub. Hosted authenticated workflow was not dispatched.

**Consultant dependencies.** - TST-02 — Repair stale Coach and workout browser-test selectors
- TST-03 — Separate preview staging live-provider and candidate test suites

**Consultant acceptance criterion.** A web-only PR runs the required checks; a failing browser or type check blocks merge; missing live credentials are reported as a separate blocked job, not silently counted as passes.

**Implementation checklist**

- Add a web CI job on relevant pull requests with a credential-free suite, plus a separately protected staging suite for authenticated workflows.
- Make the appropriate job required through owner-managed branch protection.
- Keep deployment separate from verification.

**Acceptance and testing checklist**

- A web-only PR runs the required checks
- a failing browser or type check blocks merge
- missing live credentials are reported as a separate blocked job, not silently counted as passes.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] DAT-05 · Enforce parent ownership in child database relationships

[Original card](https://trello.com/c/jvPgTVGk)

**Implementation.** Forward migration validates composite owner keys across workout exercises, sets and groceries, and ties artifact owners and messages to the same conversation. Removing a conversation detaches its artifact metadata.

**Evidence.** 20261120001100_owner_relationships.sql, tests/unit/supabase-fitness-grocery-migration.test.ts, tests/database/account-isolation.sql, and clean/prior-candidate PostgreSQL migration/schema equivalence using synthetic rows. tests/database/artifact-owner-relationships.sql checks five validated foreign keys, a legitimate conversation/message/file and detachment on parent deletion.

**Remaining acceptance.** The named two-account direct Data API rejection checks and inspection of existing staging data remain unverified.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging

**Consultant acceptance criterion.** Forged cross-owner workout/grocery child links are rejected by the database; legitimate children remain usable; deleting a parent cannot unexpectedly affect another user’s linked child.

**Implementation checklist**

- Enforce owner-consistent relationships with composite foreign keys or explicit parent-owner checks in WITH CHECK policies.
- Include artifact conversation/message relationships where applicable.
- Test direct Data API writes, not just repository-generated requests.

**Acceptance and testing checklist**

- Forged cross-owner workout/grocery child links are rejected by the database
- legitimate children remain usable
- deleting a parent cannot unexpectedly affect another user’s linked child.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] DAT-06 · Preserve grocery source and category metadata through Coach changes

[Original card](https://trello.com/c/VCxUp1nX)

**Implementation.** Coach grocery edits preserve the rich saved row, including recipe source, category, serving fields and original metadata. The authenticated client reloads full rows after a commit. Undo restores the original database snapshot.

**Evidence.** src/lib/coach/tool-transaction.ts and supabase/migrations/20261120001400_coach_tool_transactions.sql use the versioned grocery transaction. tests/database/coach-undo.sql checks source/category/classification/serving/vitamin fields after add/check and exact row restoration after undo. tests/unit/coach-mutation-persistence.test.ts verifies request mapping.

**Remaining acceptance.** Staging browser filter and reload against a real persisted recipe-derived list remain unverified.

**Consultant dependencies.** - DAT-03 — Make multi-step saves atomic and acknowledge committed results

**Consultant acceptance criterion.** Existing source/category/serving fields survive Coach add/check/undo; recipe filters still return the same original items after reload.

**Implementation checklist**

- Preserve the authoritative rich item record and apply per-item commands or lossless patches.
- Separate the model-facing projection from the persisted grocery schema.
- Add a regression in which Coach adds an item to a recipe-derived list and leaves original metadata intact.

**Acceptance and testing checklist**

- Existing source/category/serving fields survive Coach add/check/undo
- recipe filters still return the same original items after reload.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] DAT-08 · Persist expiring undo actions and workout sessions across workers

[Original card](https://trello.com/c/tVBXBZ5X)

**Implementation.** Workout plans, active sessions and tool receipts persist in owner/conversation-scoped tables with one-day expiry. Sessions and end-workout writes use the same transaction with version locking. Signed-in undo reads the existing five-minute owner/conversation receipt and rejects changed state. Preview has only per-turn memory.

**Evidence.** 20261120001400_coach_tool_transactions.sql, src/lib/coach/tool-transaction.ts and src/lib/coach/tools/workout-tools.ts. tests/database/log-transactions.sql independently queries durable session state and replays a request with one recorded audit. tests/database/coach-undo.sql exercises expiration and stale revisions; tests/unit/tools.test.ts exercises plan/start/log/end.

**Remaining acceptance.** Multi-worker routing on a deployed serverless target and mobile session restoration have not been observed.

**Consultant dependencies.** - DAT-04 — Reconcile native and web migration trees against staging
- SEC-07 — Enforce server-bound confirmation for destructive Coach actions

**Consultant acceptance criterion.** An action still behaves correctly after a simulated worker restart or routing to a second instance; expired actions return an honest recoverable state.

**Implementation checklist**

- Persist short-lived pending actions and sessions in a user-scoped durable store with expiration and versioning, or explicitly narrow the UI promise until that is available.
- Enforce ownership for plan lookups and make retries idempotent.

**Acceptance and testing checklist**

- An action still behaves correctly after a simulated worker restart or routing to a second instance
- expired actions return an honest recoverable state.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] DOC-01 · Publish current setup environment and release documentation

[Original card](https://trello.com/c/sjPhclDU)

**Implementation.** README.md now indexes local setup, the database manifest, release and verification guides and dashboard. docs/ENVIRONMENT.md lists owner/scope/defaults, docs/RELEASE-RUNBOOK.md separates current topology and live/historical release evidence, and AGENTS.md, memory.md and both historical app maps direct readers to current material.

**Evidence.** tests/unit/maintained-doc-links.test.ts checks all local links in the maintained onboarding/release documents and checks named root application environment variables against the reference. The checkout's typecheck and focused unit suite passed. Credential-free tests and separate hosted requirements are documented.

**Remaining acceptance.** Use the final combined CI/local checks for the release candidate. Environment owners must confirm hosted configuration, App Store inventory and rollback evidence before making a live readiness claim. Historical reports preserve their original evidence.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** A new developer can run the credential-free suite from the README; every environment variable has owner/scope/default guidance; release claims link to current evidence; obsolete documents cannot be mistaken for migration instructions.

**Implementation checklist**

- Create a current README, sanitized environment templates, topology/release runbook, and a dated verified-status register.
- Label historical reports as historical without rewriting their evidence.
- Add a document index and machine-checked links.
- Do not paste secrets into examples or these reports.

**Acceptance and testing checklist**

- A new developer can run the credential-free suite from the README
- every environment variable has owner/scope/default guidance
- release claims link to current evidence
- obsolete documents cannot be mistaken for migration instructions.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] IOS-01 · Decide and document the web-first versus native iOS roadmap

[Original card](https://trello.com/c/R5YZcjG9)

**Implementation.** docs/RELEASE-RUNBOOK.md maps the current web-first acceptance scope to the shipping app dependency graph, reachable web surfaces, shell navigation and retained future native packages.

**Evidence.** ios/FuelWellApp/Sources/FuelWellApp.swift launches the validated web shell. ios/project.yml shows that the app directly consumes DesignSystem; the native tab, HealthKit, native nutrition and subscription packages are documented separately. The candidate gate targets the bound web and shell paths.

**Remaining acceptance.** Founder approval of the longer-term native roadmap and acceptance of the reachable candidate on a Mac/iPhone remain outstanding. No prototype was removed.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Every claimed feature maps to a reachable shipping screen or is explicitly marked future/native-only; release gates measure the launched path.

**Implementation checklist**

- Record an explicit web-first/native migration decision, define the actual shipping dependency graph, and label native-only assets accordingly.
- Keep or archive them based on a reviewed plan.
- Test the shell and reachable web experience as the current product.

**Acceptance and testing checklist**

- Every claimed feature maps to a reachable shipping screen or is explicitly marked future/native-only
- release gates measure the launched path.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] IOS-02 · Keep external navigation outside the release-bound WKWebView

[Original card](https://trello.com/c/cxmqWLld)

**Implementation.** ios/FuelWellApp/Sources/FuelWellShellRouting.swift restricts navigation to the bound origin, about:blank and explicit external schemes. FuelWellWebView.swift applies this policy before downloads, verifies response origin, and opens external origins only for deliberate links from the main frame. The integrated ASWebAuthenticationSession handles supported OAuth callbacks.

**Evidence.** ios/FuelWellApp/Tests/FuelWellShellRoutingTests.swift exercises allowed/denied schemes, origin separation, native OAuth and return routing. tests/unit/release/native-auth-bridge.test.ts covers the web half of the callback bridge. No real OAuth login was attempted.

**Remaining acceptance.** Run Swift tests on Xcode and verify same-origin, external/new-window, blocked scheme, return/back, cancelled/successful OAuth and download behavior on a real iPhone with dedicated OAuth accounts.

**Consultant dependencies.** - IOS-01 — Decide and document the web-first versus native iOS roadmap
- AUTH-01 — Validate safe internal return paths after password and OAuth sign-in

**Consultant acceptance criterion.** Same-origin links remain in-app; external links and new-window links use the agreed browser behavior; OAuth/back/return and denied URLs are tested on a real iPhone.

**Implementation checklist**

- Keep approved app navigation in WKWebView and open ordinary external origins through an intentional external browser policy.
- Use a platform-appropriate authentication session for OAuth where necessary.
- Design explicit callback and return behavior rather than broadly allowing every origin.

**Acceptance and testing checklist**

- Same-origin links remain in-app
- external links and new-window links use the agreed browser behavior
- OAuth/back/return and denied URLs are tested on a real iPhone.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] MKT-01 · Validate marketing signup payloads and handle malformed JSON safely

[Original card](https://trello.com/c/1rUW1uQ7)

**Implementation.** src/app/api/signup/route.ts uses shared bounded JSON ingestion, strict field types and lengths, normalized email, enumerated sources and stable 400 responses before clients are created. The marketing form reflects length limits and day-log mutations use the shared parser.

**Evidence.** tests/unit/founders-signup.test.ts passes invalid syntax, primitives, arrays, oversized body and fields, wrong field types, unexpected keys, source values, normalized emails and ordinary signup. No provider traffic.

**Remaining acceptance.** No additional local acceptance criterion. Hosted rollout follows normal migration and deployment verification.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** null, arrays, numeric strings, oversized fields, invalid JSON, and unexpected objects return controlled responses; ordinary signups remain compatible.

**Implementation checklist**

- Use a bounded object schema for signup and a shared safe JSON parser for API handlers.
- Validate string lengths, source values, and email shape before creating provider clients.
- Return stable 400 responses without raw internal exception details.

**Acceptance and testing checklist**

- null, arrays, numeric strings, oversized fields, invalid JSON, and unexpected objects return controlled responses
- ordinary signups remain compatible.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] MKT-03 · Replace stale founder welcome dates and approve recipient settings

[Original card](https://trello.com/c/jrjwy58z)

**Implementation.** The undated Founders welcome email is covered by an HTML/plain-text snapshot. src/lib/email.ts requires an explicitly configured sender, uses opt-in reply-to and CC, excludes duplicate recipients, and retains the evergreen opening notice.

**Evidence.** tests/unit/founders-email.test.ts passes all four mock-provider tests for snapshot, stale dates, sender, default and configured recipients, and idempotency key. Snapshot in tests/unit/__snapshots__/founders-email.test.ts.snap.

**Remaining acceptance.** Founders need to approve the actual offer and copy, sender identity, reply-to and any CC disclosure. An approved staging recipient must verify delivery.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Rendered HTML and text contain current approved copy and correct recipient handling; stale calendar promises are removed.

**Implementation checklist**

- Have the founders approve current launch/campaign copy, centralize campaign dates, and test the generated email snapshot.
- Verify sender/reply/CC behavior through the approved test environment rather than sending live messages as an audit action.

**Acceptance and testing checklist**

- Rendered HTML and text contain current approved copy and correct recipient handling
- stale calendar promises are removed.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] OPS-01 · Support private GitHub source access in the build dashboard

[Original card](https://trello.com/c/Na7dvC5a)

**Implementation.** tools/build-dashboard/lib/github.ts fetches commits and private Contents API payloads server-side with a bearer token. tools/build-dashboard/proxy.ts and lib/data.ts require dashboard credentials and deny access by default. Commit history can render when a phase plan is absent. Dependencies and configuration are documented in tools/build-dashboard/README.md.

**Evidence.** A production build of the dashboard succeeded with dynamic authenticated pages. Local HTTP exercise returned 401 for anonymous / and /phase/1, 200 for a fixture-authenticated viewer with the expected missing-integration message and no password in HTML. tests/unit/release-observations.test.ts verifies an authenticated private-contents fixture, URL encoding and no request when token is absent.

**Remaining acceptance.** Owner confirms intended audience and grants/renews read-only Contents on the specific private repository. Verify the real private GitHub App/token, deployed Vercel dashboard and provider integration inventory before changing repository visibility. No access or visibility changes were made.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Private repository contents are read only by an approved server integration; anonymous dashboard access follows founder policy; no token is serialized to a browser.

**Implementation checklist**

- Use authenticated server-side GitHub content access with a least-privilege integration, protect the dashboard if it exposes internal status, and test behavior when the repository becomes private.
- Inventory Fly/Vercel/Actions access at the same time.

**Acceptance and testing checklist**

- Private repository contents are read only by an approved server integration
- anonymous dashboard access follows founder policy
- no token is serialized to a browser.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] OPS-02 · Align tested and shipped dependency resolution and tool ownership

[Original card](https://trello.com/c/eKCZfW8T)

**Implementation.** Root CI, Docker installation/build/runtime and Vercel lock discovery now use the root npm lock and Node. The dashboard and offline PDF utility get their own reviewed locks and verification workflow.

**Evidence.** Dockerfile; package-lock.json; tools/build-dashboard/package-lock.json; tools/pdf/package-lock.json; .github/workflows/tool-dependencies.yml; docs/WEB-VERIFICATION.md; qa-dashboard-build.log passed; qa-pdf-fixture.pdf text verified with Mermaid Draft and Reviewed labels. Both nested npm ci installs passed.

**Remaining acceptance.** No Docker engine is available here. The Docker recipe is reviewed, but a built image and its running deployment identity still require an approved builder and deployment.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** The production image dependency graph is traceable to the tested lockfile; nested utilities have documented installation/gates; CLI removal does not break generation workflows.

**Implementation checklist**

- Choose an authoritative package-manager/lockfile policy for each deployable.
- Prefer identical dependency resolution for tested and shipped web builds.
- Move CLI-only packages to development or invoke pinned tooling deliberately.
- Add separate ownership and scans for nested deployables without upgrading blindly.

**Acceptance and testing checklist**

- The production image dependency graph is traceable to the tested lockfile
- nested utilities have documented installation/gates
- CLI removal does not break generation workflows.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] OPS-03 · Make essential persistence failures visible and retryable

[Original card](https://trello.com/c/yn2rnRK3)

**Implementation.** Essential Coach writes propagate failure, action and audit commit together and retries reuse receipts. Goal/history and provider summaries are atomic. Turn history uses deterministic per-role message IDs. Noncritical sanitized provider telemetry enters an idempotent database outbox retried on subsequent audit writes.

**Evidence.** src/lib/coach/persistence.ts, src/lib/coach/tool-transaction.ts, migrations 20261120001400 through 20261120001600. tests/unit/coach-mutation-persistence.test.ts and coach-turn-confirmation.test.ts exercise failed-save outcomes. tests/database/log-transactions.sql checks durable replay and receipt/audit cardinality. tests/database/coach-incident-outbox.sql forces an unavailable telemetry sink, then verifies one sanitized delivery on recovery.

**Remaining acceptance.** No production telemetry backend or staging failure injection was used. If the database itself is unavailable before enqueue, only sanitized process logging remains possible.

**Consultant dependencies.** - DAT-03 — Make multi-step saves atomic and acknowledge committed results
- SEC-05 — Make Coach audit records append only and tamper resistant

**Consultant acceptance criterion.** Injected database failures produce the approved degraded or failed outcome; essential actions never silently lose required records; retries can be traced and do not duplicate events.

**Implementation checklist**

- Define which writes are essential for committing an action and which are recoverable background work.
- Use durable outbox/retry handling for noncritical events, report action persistence failures honestly, and add monitoring/correlation IDs without logging sensitive raw payloads.

**Acceptance and testing checklist**

- Injected database failures produce the approved degraded or failed outcome
- essential actions never silently lose required records
- retries can be traced and do not duplicate events.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] PRD-01 · Define production barcode photo and nutrition data provenance

[Original card](https://trello.com/c/Ik9KjOJx)

**Implementation.** Synthetic barcode matches are labelled as samples and unknown codes stay unknown. Photo candidates show database-serving uncertainty, require explicit review and omit fabricated confidence percentages. Saved meal items retain their original nutrition source. Catalog tests cover duplicate names/IDs, serving units and bounds, and selected recipe allergens.

**Evidence.** src/lib/food/barcode-adapter.ts and photo-estimate.ts; src/components/log/photo-estimate-review.tsx and logged-meals.tsx; src/lib/recipes-data.ts and food-database.ts; tests/unit/seed-data-verifier.test.ts, barcode-adapter.test.ts and photo-estimate.test.ts; tests/smoke.spec.ts. Chromium reviewed-portion barcode save/reload and photo draft save passed in board-evidence/coach-ui-verified.log. Both views were captured at 390 and 1280px in board-evidence/coach-{barcode,photo}-{390,1280}.png.

**Remaining acceptance.** No real barcode provider or licensed retail source was selected. Representative market-code coverage, third-party source validation and a qualified comprehensive recipe/allergen review remain open.

**Consultant dependencies.** - SEC-03 — Require account authorization and metering for photo inference

**Consultant acceptance criterion.** Representative real product codes work through the chosen provider; unknowns stay unknown; no image estimate is auto-saved or presented as verified measurement; source and portion uncertainty remain visible.

**Implementation checklist**

- Label the seed adapter honestly, choose a real barcode data provider if required, preserve nutrition sources, and keep explicit photo review before save.
- Validate curated datasets and generated variants for duplicates, allergens, units, and plausibility.
- Treat provider acquisition/licensing as a separate product dependency.

**Acceptance and testing checklist**

- Representative real product codes work through the chosen provider
- unknowns stay unknown
- no image estimate is auto-saved or presented as verified measurement
- source and portion uncertainty remain visible.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] PRD-02 · Remove sample activity from authenticated user timelines

[Original card](https://trello.com/c/Pcux62vP)

**Implementation.** Activity renders the illustrative dashboard only for explicit preview. The authenticated timeline shows the active owner's persisted workouts and activities or loading, empty and failure states.

**Evidence.** src/app/app/activity/page.tsx and tests/unit/activity-timeline.test.ts render an empty user, populated owner, owner transition and preview.

**Remaining acceptance.** A staging-device walkthrough with independently populated accounts remains unverified.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** An empty authenticated account shows no sample activity; a populated account shows only its own events; preview still demonstrates the intended flow clearly.

**Implementation checklist**

- Limit the sample timeline to explicit preview sessions.
- For real accounts, derive timeline items from actual persisted events or render a helpful empty state.
- Preserve source labels for actual estimates and disconnected signals.

**Acceptance and testing checklist**

- An empty authenticated account shows no sample activity
- a populated account shows only its own events
- preview still demonstrates the intended flow clearly.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] SEC-10 · Restrict preview host matching to exact approved hosts

[Original card](https://trello.com/c/f0rfSWKd)

**Implementation.** Local development matches only localhost, 127.0.0.1 and bracketed IPv6 loopback with a valid optional port. Deployed review requires an explicit server flag and production always excludes preview. Enablement on a development process does not admit lookalike hostnames.

**Evidence.** Targeted tests passed for exact and lookalike names, invalid ports, IPv6, deployed opt-in, public-only flags and production exclusion. See src/lib/preview-session.ts, tests/unit/preview-session.test.ts and identity-vitest.log.

**Remaining acceptance.** Local acceptance covered. Actual deployment environment and real account configuration remain under the staging owner.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Only the exact approved loopback hosts match locally; lookalike names fail; deployed preview requires explicit configuration; real account routes remain user authenticated.

**Implementation checklist**

- Parse and compare an exact allowed local hostname, account for port and IPv6 loopback explicitly, and make deployed preview opt-in through trusted configuration.
- Keep preview identity separate from authenticated identity.

**Acceptance and testing checklist**

- Only the exact approved loopback hosts match locally
- lookalike names fail
- deployed preview requires explicit configuration
- real account routes remain user authenticated.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] TST-02 · Repair stale Coach and workout browser-test selectors

[Original card](https://trello.com/c/jtffrPmu)

**Implementation.** Coach measures only the two meal actions in the plate artifact. Workout tests share a filtered results-table assertion across anonymous preview, authenticated controls and direct links. It checks the destination and every returned row's body part and workout type.

**Evidence.** The original Coach (320/430px) and workout-filter scenarios both passed on the compiled milestone, Chromium, local preview (10.2s). In an isolated browser harness, forcing the meal grid to two columns failed the original mealsStacked assertion; inserting a lower-body workout among the filtered rows failed the original expected Upper body cell assertion. See selector-regressions.log, selectors-built-baseline.log and selectors-built-mutated.log.

**Remaining acceptance.** All card acceptance checks passed locally. The additional signed-in staging variant requires a dedicated staging account.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Both original scenarios pass with precise selectors, and intentional meal-grid or workout-filter regressions still fail. No source UI change is required merely to satisfy the stale selectors.

**Implementation checklist**

- Scope meal assertions to the actual meal list/cards and workout assertions to the intended result region or uniquely named action.
- Retain containment, touch target, focus, and behavior assertions.
- Re-run these exact failures before broadening test runs.

**Acceptance and testing checklist**

- Both original scenarios pass with precise selectors, and intentional meal-grid or workout-filter regressions still fail. No source UI change is required merely to satisfy the stale selectors.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P2] TST-03 · Separate preview staging live-provider and candidate test suites

[Original card](https://trello.com/c/S18PWHWa)

**Implementation.** Configured explicit preview, mock, bounded mobile, staging, paid live and candidate browser selections. The live suite authenticates the dedicated account and uses the running target’s normal provider capability. Missing account or capability blocks the suite. Candidate checks read real account activity and distinguish the populated and empty dashboard; the credential-free mobile suite retains the sample-specific checks.

**Evidence.** tests/helpers/suites.ts; tests/helpers/suite-setup.ts; tests/unit/browser-suite-selection.test.ts; docs/WEB-VERIFICATION.md; qa-unit.log (26 suite/provider unit checks passed); qa-staging-blocked.log. Dedicated test collections can be enumerated with --list. qa-suite-counts.log lists 37 preview, five mock, 19 mobile, 42 staging, 12 normal live and 21 candidate cases on Chromium. Six extra funded benchmark cases require explicit selection. qa-ci-unit.log passed 35 checks. After correcting stale budget and signed-out workout fixtures, all five mock cases passed against the production app (qa-exact-mock-verified.log). Screenshots now go to each test’s result directory. The corrected mode selection still lists 21 Chromium candidate cases and 19 mobile cases (candidate-suite-selection.log and mobile-suite-selection.log). The independent milestone WebKit mobile run passed 19/19.

**Remaining acceptance.** Hosted staging, funded live provider and the signed native candidate still require a provisioned environment and authorized accounts. A successful preview run supplies no evidence for those modes.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Each suite documents its inputs and side effects; preview runs are credential free; real persistence tests still demand real dedicated accounts; summary distinguishes passed, failed, skipped, and blocked.

**Implementation checklist**

- Separate preview, deterministic/mock, authenticated staging, live-provider, and candidate/native projects.
- Resolve provider test capability consistently with runtime configuration.
- Provide safe setup and explicit blocked outcomes without weakening the release-account requirement.

**Acceptance and testing checklist**

- Each suite documents its inputs and side effects
- preview runs are credential free
- real persistence tests still demand real dedicated accounts
- summary distinguishes passed, failed, skipped, and blocked.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P3] DES-01 · Document scoped theme ownership and component-state baselines

[Original card](https://trello.com/c/zGlurWPn)

**Implementation.** Named token owners/scopes for marketing, v2, product/preview and native; reconciled the reference palette’s macro and mono entries. Captured compact and desktop Daily Review disclosure states and added color-scope, keyboard and indicator-image comparisons.

**Evidence.** docs/THEME-OWNERSHIP.md; docs/ui-loop/daily-review-states; tests/theme-ownership.spec.ts; tests/theme-ownership.spec.ts-snapshots. Optimized preview screening passed all 37 browser cases, including exact scoped colors, disclosure indicator pixels, focus, and keyboard activation at 320 and 1280 px. Generated Swift tokens passed the native theme drift check. See browser-preview.log, screening-preview.log and qa-native-theme.log.

**Remaining acceptance.** Local synthetic preview evidence covers this focused component and the selected marketing/product routes. It does not establish running deployment parity or brand-owner approval of a wider redesign.

**Consultant dependencies.** No hard prerequisite recorded. Coordinate shared files and environment work before implementation.

**Consultant acceptance criterion.** Each token layer has an owner and intended routes; marketing changes do not alter /app or /preview; focused visual regressions cover desktop and compact mobile.

**Implementation checklist**

- Document canonical tokens by surface, remove genuinely unused/contradictory definitions, and add component-state examples and visual baselines for reachable product components.
- Defer broad restyling until the release/privacy/data issues are addressed.

**Acceptance and testing checklist**

- Each token layer has an owner and intended routes
- marketing changes do not alter /app or /preview
- focused visual regressions cover desktop and compact mobile.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## [P3] DEV-01 · Extract cohesive feature modules after regression coverage exists

[Original card](https://trello.com/c/QWquwivh)

**Implementation.** Extracted the covered Daily Review disclosure from the 1,300-line daily detail UI without rewriting its semantics or transitions. The parent retains orchestration and passes its current open state.

**Evidence.** src/components/daily-detail/daily-review-section.tsx; src/components/daily-detail/detail-surfaces.tsx; tests/daily-review-ledger.spec.ts. The optimized Chromium preview run passed the seven responsive ledger tests and both focused disclosure tests. The phone ledger tests wait for the real client media-query state before activating controls. See browser-preview.log and screening-preview.log.

**Remaining acceptance.** Focused source and preview scope only. No broad feature rewrite is required.

**Consultant dependencies.** - TST-01 — Add required web pull-request quality checks

**Consultant acceptance criterion.** The selected feature can be changed with focused tests and a small reviewable diff; behavior and accessibility remain stable. This is optional maintainability work, not an immediate release blocker.

**Implementation checklist**

- After behavior is covered, extract cohesive feature hooks, validation/domain services, and small view sections along actual change boundaries.
- Keep data generators separate.
- Start with the module touched by a funded remediation rather than launching a repository-wide refactor.

**Acceptance and testing checklist**

- The selected feature can be changed with focused tests and a small reviewable diff
- behavior and accessibility remain stable. This is optional maintainability work, not an immediate release blocker.
- Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
