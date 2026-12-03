# Zach Karp: 45-card engineering register

**VERIFIED NOW (2026-12-03):** Parsed both original board JSON exports and the recovered November 20 HTML dataset by card ID. Both exports have the same 45 actionable titles, short URLs, card numbers and 306 normalized implementation/acceptance entries (91 checklists including the guide). There are 52 cards overall. An immutable copy of the unredacted board is sealed in private/; the original offline HTML is also included. See the source ledger for decryption.

**How to read:** VERIFIED NOW identifies board records, files and new checks. REPORTED EARLIER describes the November 20 engineering assessment and proposed leads; a passing historical check is not a fresh staging acceptance. A reference to candidate 5c2ef45d101ad709450de6080d32479d3a9e0877 identifies the source snapshot, not necessarily the originating change. Check service and test appendices for newer observations. All remaining actions are recommendations, not approval to execute.

## REL-01 | Restore verified immutable iOS release manifests

**VERIFIED NOW:** [Trello card #7](https://trello.com/c/K6fDmfEK) · P0 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/RELEASE-RUNBOOK.md`, `ios/FuelWellApp/Tests/ReleaseManifestTests.swift`, `tests/unit/release-build-provenance.test.ts`, `tests/unit/release-manifest.test.ts`.

**REPORTED EARLIER (2026-11-20):** Hosted failure. The integrated build ties the schema-1 Vercel manifest to reviewed source. The candidate checker now explicitly requires schema 1. The native ReleaseBinding rejects mismatched start ports, deployment paths and manifest responses from a redirected URL. The rollback evidence fields and stop condition are in docs/RELEASE-RUNBOOK.md.

**REPORTED EARLIER, evidence:** Tests in tests/unit/release-manifest.test.ts and tests/unit/release-build-provenance.test.ts verify all six Vercel fields, 503 on missing/conflicting provenance and a separate Fly image schema. On Nov 20, the generated Vercel origin for dpl_9xQ5jCFR2qMbAH4jWmPxqZbr8Mwu, Vercel alias and Fly endpoint each returned FuelWell JSON 503/no-store. The Vercel deployment list contained no source SHA. Swift mismatch tests are in ios/FuelWellApp/Tests/ReleaseManifestTests.swift.

**VERIFIED NOW, handoff disposition:** Blocked: four public manifest GETs returned 503 on 2026-12-03 (SERVICES.md).

**REPORTED EARLIER, remaining / proposed lead:** Release owner must identify a known-good immutable rollback origin/build and obtain an approved candidate deployment whose manifest returns 200 and matches the exact provider record and native binary. Xcode/device testing and the live rollback target remain open. Lead: Release lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** Manifest HTTP 200 on the intended immutable origin; all six fields match the source and native binding; candidate gate rejects a deliberate mismatch; rollback target documented.

- Implementation: Inspect the failing immutable deployment logs and metadata, identify the authoritative source SHA, and supply release metadata through a reproducible deployment process.
- Implementation: Keep validation fail closed.
- Implementation: If the existing immutable artifact cannot be repaired without redeployment, create a new immutable candidate and update the release evidence rather than fabricating the old identity.
- Acceptance and testing: Manifest HTTP 200 on the intended immutable origin
- Acceptance and testing: all six fields match the source and native binding
- Acceptance and testing: candidate gate rejects a deliberate mismatch
- Acceptance and testing: rollback target documented.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## GOV-01 | Make the product repository private and verify integration access

**VERIFIED NOW:** [Trello card #16](https://trello.com/c/cpj3MPyu) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · see the implementation/evidence description below and the pinned candidate.

**REPORTED EARLIER (2026-11-20):** Approval needed. Prepared an owner decision and integration checklist for the exact repository visibility change. Source and the audit handoff are held privately for review.

**REPORTED EARLIER, evidence:** GitHub on November 20 reported RBarbieri13/FuelWell public with connected owner-level administration. The main and release tips matched the two integrated histories. visibility-proposal.md records the GitHub, Fly, Vercel, dashboard, and iOS integration checks. The November 18 offline scan covered historical revisions and reported no apparent privileged credential under its rules.

**VERIFIED NOW, handoff disposition:** GitHub still public. No visibility or membership change.

**REPORTED EARLIER, remaining / proposed lead:** Robby must approve and make the visibility change or explicitly authorize it. Confirm the named collaborator roster and source integrations, then observe denied anonymous access and permitted collaborator access. Historical provider logs and external copies remain unverified. Lead: Robby.

**Original acceptance (VERIFIED NOW from the saved tracker):** Unauthenticated repository access is denied; invited collaborators and required deployment integrations retain access; no application secrets are moved to client code; evidence of the owner action is recorded.

- Implementation: Have the owner change visibility to private after checking authorized collaborators and deployment integrations.
- Implementation: Keep this audit and any security detail out of public commits or issues.
- Implementation: Review reachable history, artifacts, and logs with secret-scanning tools; rotate any credentials actually found to have been exposed.
- Implementation: See the separate repository risk memo.
- Acceptance and testing: Unauthenticated repository access is denied
- Acceptance and testing: invited collaborators and required deployment integrations retain access
- Acceptance and testing: no application secrets are moved to client code
- Acceptance and testing: evidence of the owner action is recorded.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-01 | Triage and upgrade vulnerable production dependencies

**VERIFIED NOW:** [Trello card #24](https://trello.com/c/Pe429xHN) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/DEPENDENCY-REVIEW.md`.

**REPORTED EARLIER (2026-11-20):** Verified locally. Mapped all 16 original high/critical root package entries and their advisories to removed or updated lock resolutions. Root web CLI is absent from production. Targeted independent fixes also address the dashboard and offline PDF high/critical entries.

**REPORTED EARLIER, evidence:** docs/DEPENDENCY-REVIEW.md; November 20 npm audit --omit=dev and full audit returned zero root advisories; dashboard full audit zero; PDF zero high/critical (two low and one moderate). nov20-root-production-audit.json; nov20-root-full-audit.json; nov20-build-dashboard-final-audit.json; nov20-pdf-final-audit.json.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Verify reviewed artifact versions and run real authenticated staging and installed-device tests before closing release acceptance. PDF tooling retains the documented lower-severity transitive entries. Lead: Build engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Advisory register includes applicability and disposition for every critical/high entry; targeted upgrades pass unit, build, authenticated regressions, and mobile checks; production artifact uses the reviewed lockfile.

- Implementation: Triage each advisory against the actual deployment, then upgrade Next.js and compatible dependencies on an isolated branch.
- Implementation: Remove or relocate CLI-only packages from production declarations where practical.
- Implementation: Use explicit reviewed upgrades and regenerate the authoritative lockfile; do not apply a blanket force fix.
- Implementation: Re-run all gates and verify the deployed version.
- Acceptance and testing: Advisory register includes applicability and disposition for every critical/high entry
- Acceptance and testing: targeted upgrades pass unit, build, authenticated regressions, and mobile checks
- Acceptance and testing: production artifact uses the reviewed lockfile.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## TST-01 | Add required web pull-request quality checks

**VERIFIED NOW:** [Trello card #33](https://trello.com/c/3fvOOnVs) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `.github/workflows/root-web-ci.yml`, `.github/workflows/web-staging.yml`, `docs/WEB-VERIFICATION.md`.

**REPORTED EARLIER (2026-11-20):** Approval needed. Root Web CI gates each PR on lint, types, unit, clean database, build, dependency audits, and separately selected credential-free preview, mocked Coach and compact browser checks. A manual staging environment job checks the dedicated account.

**REPORTED EARLIER, evidence:** .github/workflows/root-web-ci.yml; .github/workflows/web-staging.yml; docs/WEB-VERIFICATION.md; qa-staging-blocked.log confirms a missing account returns BLOCKED with a nonzero exit.

**VERIFIED NOW, handoff disposition:** Local root lint, types, build and unit passed; preview 30/37. Not a green gate.

**REPORTED EARLIER, remaining / proposed lead:** Owner must configure trusted branches, required PR status checks, staging secrets and reviewers and demonstrate a green PR and a failing required check on GitHub. Hosted authenticated workflow was not dispatched. Lead: Repository admin + QA.

**Original acceptance (VERIFIED NOW from the saved tracker):** A web-only PR runs the required checks; a failing browser or type check blocks merge; missing live credentials are reported as a separate blocked job, not silently counted as passes.

- Implementation: Add a web CI job on relevant pull requests with a credential-free suite, plus a separately protected staging suite for authenticated workflows.
- Implementation: Make the appropriate job required through owner-managed branch protection.
- Implementation: Keep deployment separate from verification.
- Acceptance and testing: A web-only PR runs the required checks
- Acceptance and testing: a failing browser or type check blocks merge
- Acceptance and testing: missing live credentials are reported as a separate blocked job, not silently counted as passes.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## AUTH-01 | Validate safe internal return paths after password and OAuth sign-in

**VERIFIED NOW:** [Trello card #8](https://trello.com/c/9K1EFx1r) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/components/auth/native-oauth-bridge.ts`, `tests/auth-returns.spec.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Password login, OAuth, native sign-in, middleware and the server callback share an app-path validator. The validator rejects malformed percent encodings and decoded control characters in query strings while preserving valid deep-link queries.

**REPORTED EARLIER, evidence:** Six Chromium navigation checks passed against a loopback provider fixture: three real password-form submissions and three intercepted OAuth authorization requests covered valid deep links, unapproved routes and malformed encodings. Unit tests cover callback origin and an existing session. See tests/auth-returns.spec.ts, src/components/auth/native-oauth-bridge.ts, identity-browser-final.log (first six cases) and identity-vitest.log.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Robby must verify the successful provider-to-app round trip using the registered staging OAuth provider and dedicated test account. Lead: Robby + QA.

**Original acceptance (VERIFIED NOW from the saved tracker):** Unsafe return targets are rejected in unit and browser tests; valid app deep links still work after password and OAuth sign-in; callback output always retains the approved origin.

- Implementation: Create one safe internal return-path validator used by login, OAuth and callback.
- Implementation: Permit only approved relative application paths, reject protocol-relative paths, schemes, credentials/authority tricks, control characters and malformed encodings, and default to the dashboard.
- Implementation: Never rely on string concatenation as an origin check.
- Acceptance and testing: Unsafe return targets are rejected in unit and browser tests
- Acceptance and testing: valid app deep links still work after password and OAuth sign-in
- Acceptance and testing: callback output always retains the approved origin.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## AUTH-02 | Complete password recovery with a new-password form

**VERIFIED NOW:** [Trello card #9](https://trello.com/c/Fg9CeAen) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/(auth)/callback/route.ts`, `tests/smoke.spec.ts`, `tests/unit/app-identity.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. The recovery callback returns a verified exchange to the dedicated password form. Failed or incomplete reset links now show a recovery-specific explanation and a direct retry, including when a previous session is still active. The password action rechecks the form owner's identity before updating.

**REPORTED EARLIER, evidence:** Unit tests passed for successful and expired callback exchanges, a previous session, retry routing and rejection after an account switch. On the compiled milestone, the Chromium smoke test followed an incomplete recovery link to the fresh reset form in 1.3s. See screening-preview.log, src/app/(auth)/callback/route.ts, tests/smoke.spec.ts and tests/unit/app-identity.test.ts.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Robby must confirm the hosted template and allowed redirect, then verify the email, new password, logout/login and old, expired and reused links for a dedicated staging account. Lead: Robby + QA.

**Original acceptance (VERIFIED NOW from the saved tracker):** A dedicated test account completes request, email link, recovered session, new password, logout, and new-password login; old/expired/reused links fail safely. No real prospects receive test emails.

- Implementation: Add a dedicated recovery completion route and validated new-password form using the provider-supported recovered session.
- Implementation: Restrict callback return paths, handle expired/reused links, and provide a safe retry.
- Implementation: Confirm the intended Supabase email template and allowed redirect URLs in staging.
- Acceptance and testing: A dedicated test account completes request, email link, recovered session, new password, logout, and new-password login
- Acceptance and testing: old/expired/reused links fail safely. No real prospects receive test emails.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-01 | Scope and restore goals integrations and meal plans per user

**VERIFIED NOW:** [Trello card #10](https://trello.com/c/CZYtCcwl) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/use-meal-plan.ts`, `tests/database/account-isolation.sql`, `tests/unit/use-meal-plan.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Weekly plans and goal/integration state follow account and calendar transitions. Only an explicit preview receives sample meals. Creating a real starter plan marks suggested meals as planned. Goals and provider summaries commit atomically. Clearing account state leaves an empty plan.

**REPORTED EARLIER, evidence:** src/lib/use-meal-plan.ts, goal-context-sync.tsx and 20261120001500_goal_context_transactions.sql. Local signed-in/preview/expired-session mocks cover account switches, stale replies, server hydration and network failures in tests/unit/use-meal-plan.test.ts, use-goal-context-store.test.ts and account-switch-isolation.test.ts. PostgreSQL tests/database/account-isolation.sql exercises synthetic user-scoped plans.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Two real staging logins in one browser and an independent new-device restore still require staging credentials. Lead: Robby + QA.

**Original acceptance (VERIFIED NOW from the saved tracker):** Two users on one browser never share goals/plans; a new browser restores the same real plan; a new user sees no invented logged meals; network failure is shown as unavailable, not substituted with sample progress.

- Implementation: Introduce user-scoped state lifecycles and an explicit preview-only seed.
- Implementation: Persist meal planning in a real per-user data model, hydrate goals/integrations from the server, and make an empty real account genuinely empty.
- Implementation: Clear and reinitialize all stores on account/date changes.
- Acceptance and testing: Two users on one browser never share goals/plans
- Acceptance and testing: a new browser restores the same real plan
- Acceptance and testing: a new user sees no invented logged meals
- Acceptance and testing: network failure is shown as unavailable, not substituted with sample progress.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-02 | Build signed-in Coach context from authoritative server data

**VERIFIED NOW:** [Trello card #11](https://trello.com/c/ddolD8ba) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/api/coach/turn/route.ts`, `src/lib/coach/server-snapshot.ts`, `tests/unit/coach-server-snapshot.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Signed-in turns rebuild the active account’s day from its repositories and use persisted chat history. Added bounded preview records, meal-total consistency, validated attachment types and sizes, derived preview guidance, and date-labelled memory that replaces stale current facts.

**REPORTED EARLIER, evidence:** src/lib/coach/server-snapshot.ts, preview-snapshot.ts and knowledge.ts; src/app/api/coach/turn/route.ts; tests/unit/coach-server-snapshot.test.ts, coach-preview-snapshot.test.ts, coach-knowledge.test.ts, coach-turn-confirmation.test.ts.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** A hosted two-account rehearsal with actual staging records is pending. Lead: Robby + Coach engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Server context reflects actual account records when the browser sends contradictory data; malformed snapshots fail safely; two profiles produce distinct context based on their real records.

- Implementation: For signed-in turns, load the minimum authoritative context on the server and explicitly merge allowed transient input.
- Implementation: Define a complete bounded snapshot schema for preview and any client hints, including totals consistency and attachment limits.
- Implementation: Track provenance and avoid persisting unknown or stale facts as verified history.
- Acceptance and testing: Server context reflects actual account records when the browser sends contradictory data
- Acceptance and testing: malformed snapshots fail safely
- Acceptance and testing: two profiles produce distinct context based on their real records.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-03 | Make multi-step saves atomic and acknowledge committed results

**VERIFIED NOW:** [Trello card #12](https://trello.com/c/92s2bQtZ) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/coach/client-store.ts`, `src/lib/log-transaction.ts`, `tests/database/log-transactions.sql`, `tests/unit/coach-turn-confirmation.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Meal, workout and grocery writes run through one PostgreSQL operation with rollback, revision conflicts and request receipts. Ordinary Coach mutations, workout state, derived goal context, undo and audit commit together. Authenticated clients refresh committed data with reads. Goal/history and integration/account writes also use transactions.

**REPORTED EARLIER, evidence:** 20261120001300_log_transactions.sql, 20261120001400_coach_tool_transactions.sql, src/lib/log-transaction.ts and src/lib/coach/client-store.ts. Disposable PostgreSQL tests/database/log-transactions.sql, log-transaction-race.sh and coach-confirmation-race.sh verify failure rollback, replay and competing edits. tests/unit/coach-turn-confirmation.test.ts checks no success or mutation after failed storage.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Managed Supabase Data API, staging acceptance and device UI still need live validation. Lead: Robby + app engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Injected failures between writes preserve the previous valid state; two concurrent edits have a defined conflict outcome; final success is emitted only after the committed result is known.

- Implementation: Move multi-row invariants into transactional RPCs, add optimistic concurrency/version checks, and define a single authoritative persistence owner per mutation.
- Implementation: Stream provisional UI separately from committed acknowledgments.
- Implementation: Make durable failure visible and retryable with idempotency keys.
- Acceptance and testing: Injected failures between writes preserve the previous valid state
- Acceptance and testing: two concurrent edits have a defined conflict outcome
- Acceptance and testing: final success is emitted only after the committed result is known.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-04 | Reconcile native and web migration trees against staging

**VERIFIED NOW:** [Trello card #13](https://trello.com/c/ITB1dCGt) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `ios/supabase/archive/README.md`, `tools/supabase/check-web-lineage.sql`.

**REPORTED EARLIER (2026-11-20):** Staging check. Moved native prototype SQL outside automatic migration discovery, corrected the historical deployment guidance and documented environment ownership. The web runner checks existing column shapes, recognizes both spellings of its renamed migration and rolls back a schema change when a ledger version conflicts.

**REPORTED EARLIER, evidence:** An isolated PostgreSQL 17 runner test passed repeated apply, historical-alias lookup, collision rollback and refusal of the known native Coach shape. Local clean and prior-web-candidate upgrade schema dumps matched and retained a synthetic grocery row. See ios/supabase/archive/README.md, tools/supabase/check-web-lineage.sql, lineage-guard.log and the database verification logs.

**VERIFIED NOW, handoff disposition:** Managed FuelWell database INACTIVE; remote migration list timed out. Do not mix lineages.

**REPORTED EARLIER, remaining / proposed lead:** Robby must compare the actual staging ledger, schema and permissions and check the live application's queries with two test accounts. Any repair for a mixed hosted schema must be based on that inventory. Lead: Robby.

**Original acceptance (VERIFIED NOW from the saved tracker):** A fresh database and an upgrade database both reach the same expected schema; all app queries succeed; migration ledger and environment mapping are documented; conflicting trees cannot be applied accidentally.

- Implementation: Identify each tree’s intended target, choose a canonical migration chain for the shipping web-first product, and compare it with staging introspection.
- Implementation: Write explicit additive repair migrations where needed.
- Implementation: Mark historical native migrations as archival or separate-target only; never drop production tables as an initial repair.
- Acceptance and testing: A fresh database and an upgrade database both reach the same expected schema
- Acceptance and testing: all app queries succeed
- Acceptance and testing: migration ledger and environment mapping are documented
- Acceptance and testing: conflicting trees cannot be applied accidentally.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-07 | Fix local calendar dates and open-tab day rollover

**VERIFIED NOW:** [Trello card #14](https://trello.com/c/b2czdiD9) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/components/calendar-day-sync.tsx`, `src/lib/calendar-day.ts`, `tests/database/log-transactions.sql`, `tests/unit/calendar-day.test.ts`.

**REPORTED EARLIER (2026-11-20):** Device check. The device IANA time zone defines the business day. Server-rendered summaries, day-log APIs, Coach and client stores share local dates and exclusive UTC day boundaries. Mounted stores refresh at local midnight and on return to the tab, account changes and travel.

**REPORTED EARLIER, evidence:** src/lib/calendar-day.ts, server-calendar-day.ts and src/components/calendar-day-sync.tsx. tests/unit/calendar-day.test.ts covers Chicago evening, UTC midnight, DST transitions, a different travel zone, midnight timers and resume. tests/database/log-transactions.sql saves a Chicago evening meal under its local date.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** The business-date policy is assumed to follow the device zone. Device travel and staging use across local midnight still require acceptance. Lead: QA + Robby.

**Original acceptance (VERIFIED NOW from the saved tracker):** Tests cover Chicago evening, UTC midnight, local midnight, daylight-saving transitions, travel, and a continuously open tab; all surfaces reconcile the same day.

- Implementation: Define a user time-zone-aware business date, pass it consistently through UI/API/repositories, and recalculate stores on rollover, visibility regain, and date navigation.
- Implementation: Convert local day bounds into UTC instants deliberately rather than treating a local label as UTC midnight.
- Acceptance and testing: Tests cover Chicago evening, UTC midnight, local midnight, daylight-saving transitions, travel, and a continuously open tab
- Acceptance and testing: all surfaces reconcile the same day.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-09 | Unify preview and authenticated identity across pages and APIs

**VERIFIED NOW:** [Trello card #15](https://trello.com/c/Z9o7knIr) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/api/coach/audit/route.ts`, `src/app/api/coach/turn/route.ts`, `src/lib/app-identity.ts`, `tests/unit/account-switch-isolation.test.ts`, `tests/unit/app-identity.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Preview-capable Coach endpoints, auth forms and signed-in app pages use one authenticated-first identity resolver. A provider lookup failure on the Coach endpoints returns a retryable failure instead of selecting sample identity. Owner-bound mutations and browser storage scopes remain in place.

**REPORTED EARLIER, evidence:** Local tests verified authenticated user precedence, signed-out preview, lookup failure, changed-owner write rejection and storage isolation. See src/lib/app-identity.ts, src/app/api/coach/turn/route.ts, src/app/api/coach/audit/route.ts, tests/unit/app-identity.test.ts, tests/unit/account-switch-isolation.test.ts and identity-vitest.log.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Robby must verify sign-in, sign-out, profile and target consistency across the deployed app and Coach using isolated staging accounts on a preview-enabled origin. Lead: Robby + QA.

**Original acceptance (VERIFIED NOW from the saved tracker):** An authenticated test user sees their own profile/targets on every route, and a sample reviewer never mutates a real account. Tests cover sign-in/out transitions on a preview-enabled host.

- Implementation: Resolve one authenticated-versus-preview mode centrally and use it consistently across server pages, client stores and APIs.
- Implementation: Prefer real account data after real sign-in, or deliberately block real account mutations inside an explicitly separate sample-only environment.
- Implementation: Label the selected mode truthfully.
- Acceptance and testing: An authenticated test user sees their own profile/targets on every route, and a sample reviewer never mutates a real account. Tests cover sign-in/out transitions on a preview-enabled host.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## PRV-01 | Implement supported export deletion and retention workflows

**VERIFIED NOW:** [Trello card #20](https://trello.com/c/nIgEWbfF) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/ACCOUNT-DATA-LIFECYCLE.md`, `tests/database/account-storage-lifecycle.sql`.

**REPORTED EARLIER (2026-11-20):** Staging check. The signed-in JSON export paginates records, includes saved account state, stored private workout drafts, owner-linked legacy membership records and one-hour private file links. Confirmed deletion removes bytes through the Storage API then calls a service-only SQL finalizer that checks the nonce, surviving objects and row ownership. Concurrent authenticated uploads serialize with account removal. Settings clears the confirmed owner's caches. Retention boundaries and retry steps are documented in docs/ACCOUNT-DATA-LIFECYCLE.md and on /privacy.

**REPORTED EARLIER, evidence:** Disposable PostgreSQL 17 tests/database/account-storage-lifecycle.sql covers two-owner isolation, pending storage preventing finalization, scoped workout-draft export, draft/receipt cascade cleanup and stale JWTs after deletion. Mocked route/storage tests cover export over 1,100 rows, file links, auth, replay, partial removal retry and cache cleanup. Seven focused Vitest files passed 48 tests.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Run both hosted staging accounts through signed-link download, Storage byte removal, retry and cache checks. Confirm provider backup/log retention, separately held marketing data, monitoring, support ownership and privacy review. No actual provider account was deleted. Lead: Robby + privacy lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** A dedicated staging user can export and request deletion through the documented route; object cleanup and cache invalidation are checked; failure/retry cases do not leave falsely completed requests; published promises match reality.

- Implementation: Implement and test an authorized export/delete process, or establish a real monitored manual support process with honest UI/copy while implementation proceeds.
- Implementation: Reconcile disclosures with actual provider data flows and retention.
- Implementation: Obtain appropriate privacy review rather than claiming compliance from code alone.
- Acceptance and testing: A dedicated staging user can export and request deletion through the documented route
- Acceptance and testing: object cleanup and cache invalidation are checked
- Acceptance and testing: failure/retry cases do not leave falsely completed requests
- Acceptance and testing: published promises match reality.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-04 | Make the Coach usage ledger server controlled

**VERIFIED NOW:** [Trello card #27](https://trello.com/c/uLH62V4C) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/coach/paid-usage.ts`, `supabase/migrations/20261118090000_coach_paid_usage.sql`, `tests/database/coach-metering.sh`, `tests/unit/paid-usage.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. The database restricts ledger reads to the owner and writes to the service. Nonnegative accounting fields, UUID events and unique reservation settlements prevent clients from reducing spend.

**REPORTED EARLIER, evidence:** supabase/migrations/20261118090000_coach_paid_usage.sql; src/lib/coach/paid-usage.ts; tests/database/coach-metering.sh; tests/unit/paid-usage.test.ts.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Hosted Supabase grants, owner-select behavior through its Data API and historical row quality still require staging verification. Lead: Robby.

**Original acceptance (VERIFIED NOW from the saved tracker):** User A cannot insert, update, or delete usage through its public client; authorized server usage succeeds; negative rows are rejected; the spend total cannot be reduced by user requests.

- Implementation: Make usage append-only through a server-owned narrowly scoped RPC or backend identity, with owner SELECT only.
- Implementation: Add nonnegative constraints and immutable event identifiers.
- Implementation: Do not put service-role credentials in a browser or iOS client.
- Implementation: Preserve auditability when applying the migration.
- Acceptance and testing: User A cannot insert, update, or delete usage through its public client
- Acceptance and testing: authorized server usage succeeds
- Acceptance and testing: negative rows are rejected
- Acceptance and testing: the spend total cannot be reduced by user requests.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-05 | Make Coach audit records append only and tamper resistant

**VERIFIED NOW:** [Trello card #28](https://trello.com/c/8hy4EGAK) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/api/coach/audit/route.ts`, `src/lib/coach/persistence.ts`, `supabase/migrations/20261120000100_goal_target_policy.sql`, `tests/database/coach-confirmations.sql`.

**REPORTED EARLIER (2026-11-20):** Staging check. Audits are owner-readable and server append-only. Added a server-issued correlation ID for turn activity and atomic RPC writes. The activity endpoint reports failed reads and falls back to the event ID for historical records. Retention follows account lifetime and authorized cascading deletion.

**REPORTED EARLIER, evidence:** src/lib/coach/persistence.ts and atomic-confirmation.ts; src/app/api/coach/audit/route.ts; supabase/migrations/20261120000100_goal_target_policy.sql; tests/database/coach-confirmations.sql and coach-metering.sh.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Staging Data API and authorized deletion rehearsal remain unverified; prior events have independent event IDs rather than historical turn grouping. Lead: Robby + Coach engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Normal users can read their own permitted activity but cannot rewrite it; audit events have actor, action, outcome, correlation ID, and timestamp; tampering attempts fail in staging.

- Implementation: Use append-only server-controlled writes, owner-readable views or policies, and a documented retention model.
- Implementation: Restrict update/delete privileges and provide any legally or product-required deletion through an intentional authorized workflow rather than arbitrary row editing.
- Acceptance and testing: Normal users can read their own permitted activity but cannot rewrite it
- Acceptance and testing: audit events have actor, action, outcome, correlation ID, and timestamp
- Acceptance and testing: tampering attempts fail in staging.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-07 | Enforce server-bound confirmation for destructive Coach actions

**VERIFIED NOW:** [Trello card #30](https://trello.com/c/seygH1Qo) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/api/coach/turn/route.ts`, `src/lib/coach/confirmation.ts`, `tests/database/coach-confirmations.sql`, `tests/unit/coach-confirmation-scope.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. High-impact Coach tools use signed, single-use, expiring tokens bound to session, owner, conversation, arguments, target state and revision. The database commits the action and audit outcome atomically and rejects concurrent replays.

**REPORTED EARLIER, evidence:** src/lib/coach/confirmation.ts and atomic-confirmation.ts; src/app/api/coach/turn/route.ts; tests/unit/coach-confirmation-scope.test.ts and coach-turn-confirmation.test.ts; tests/database/coach-confirmations.sql and coach-confirmation-race.sh.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Live user-session and deployed RPC behavior await two-account staging. Lead: Robby + Coach engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Missing, foreign, expired, replayed, or altered confirmation tokens cannot mutate state; one valid approval executes exactly once and leaves a durable outcome.

- Implementation: Represent high-impact pending actions on the server, bind them to authenticated user, conversation, exact arguments and expiry, and require a single-use token on confirmation.
- Implementation: Separate ordinary card actions from confirmed destructive actions.
- Implementation: Continue to enforce ownership through repositories and RLS.
- Acceptance and testing: Missing, foreign, expired, replayed, or altered confirmation tokens cannot mutate state
- Acceptance and testing: one valid approval executes exactly once and leaves a durable outcome.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-09 | Isolate Coach chat caches across browser accounts

**VERIFIED NOW:** [Trello card #32](https://trello.com/c/rBU6ybVB) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/coach/client-store.ts`, `tests/coach.spec.ts`, `tests/unit/coach-client-store.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Authenticated chat only hydrates from owner-checked server history. Failed/empty responses and identity changes clear state, retries, queued mutations and in-flight work. Preview chat now uses tab session storage and discards the former persistent preview/unscoped key.

**REPORTED EARLIER, evidence:** src/lib/coach/client-store.ts and chat-storage.ts; tests/unit/coach-client-store.test.ts, profile-preferences.test.ts and authenticated-storage-authority.test.ts; tests/coach.spec.ts and grocery-mobile.spec.ts preview fixtures.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** A→logout→B and expired-session transitions with two real staging accounts remain pending. Lead: Robby + QA.

**Original acceptance (VERIFIED NOW from the saved tracker):** A->logout->B and A->expired session->B tests show no A content, including when B has no messages or the history request fails; preview history remains isolated.

- Implementation: Scope caches by authenticated user and by preview session, make an empty authenticated history authoritative, clear sensitive in-memory state on identity changes, and avoid showing cached account data before identity resolution.
- Implementation: Apply the same principle to retry and history-error handling.
- Acceptance and testing: A->logout->B and A->expired session->B tests show no A content, including when B has no messages or the history request fails
- Acceptance and testing: preview history remains isolated.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## REL-03 | Separate configured readiness from verified live provider health

**VERIFIED NOW:** [Trello card #22](https://trello.com/c/4FBU2X6W) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/launch-preflight.ts`, `src/lib/release-observations.ts`, `supabase/migrations/20261120121500_release_probe_observations.sql`, `tests/database/release-probes.sh`.

**REPORTED EARLIER (2026-11-20):** Provider check. src/lib/launch-preflight.ts distinguishes static configuration and deployment binding. src/lib/release-observations.ts, the passive health routes and supabase/migrations/20261120121500_release_probe_observations.sql store recent server-only database/provider results by actual deployment, SHA and selected provider. Only an authenticated operator can run a paid probe and attest its completed candidate workflow. Freshness expires after two hours. The shell gate attests after its browser and simulator journeys.

**REPORTED EARLIER, evidence:** Focused Vitest covers authorization, missing/stale/future observations, configuration versus live status, deferred calls and sanitized failures. Using fresh local PostgreSQL 17 and tests/database/release-probes.sh, one session wrote a successful observation, a second read and attested it, and neither browser role had observation-table privileges. No paid provider calls were run.

**VERIFIED NOW, handoff disposition:** No paid provider probe or staging attestation in this handoff.

**REPORTED EARLIER, remaining / proposed lead:** Database owner applies the reviewed migration to approved staging and configures release operator and paid budget. Run the trusted probe and verify the resulting passive HTTP health report from another hosted worker, its expiry and the completed candidate workflow. Lead: Release lead + Robby.

**Original acceptance (VERIFIED NOW from the saved tracker):** Readiness explains exactly what was checked and when; missing/stale evidence cannot yield a release-ready verdict; a successful trusted probe is visible across workers without exposing credentials.

- Implementation: Define explicit configuration, deployment, database, provider-probe, and workflow readiness states.
- Implementation: Store recent trusted probe outcomes durably with timestamps and expiry.
- Implementation: Reuse a common provider resolver across health endpoints, and display unknown as unknown.
- Implementation: Keep public health checks passive.
- Acceptance and testing: Readiness explains exactly what was checked and when
- Acceptance and testing: missing/stale evidence cannot yield a release-ready verdict
- Acceptance and testing: a successful trusted probe is visible across workers without exposing credentials.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-02 | Protect the paid live-preflight inference probe

**VERIFIED NOW:** [Trello card #25](https://trello.com/c/xhePbbc4) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/api/launch-preflight/route.ts`, `src/lib/live-launch-preflight.ts`, `tests/database/coach-metering.sh`, `tests/unit/launch-preflight-route.test.ts`, `tools/release/test-ios-candidate-ui.sh`.

**REPORTED EARLIER (2026-11-20):** Provider check. Public GET is passive. Live POST requires the operator secret or designated verified bearer, a bounded model request and shared paid reservation. Release tooling records trusted observations and consumes the operator path.

**REPORTED EARLIER, evidence:** src/app/api/launch-preflight/route.ts, src/lib/live-launch-preflight.ts, tools/release/test-ios-candidate-ui.sh, tests/unit/launch-preflight-route.test.ts and live-launch-preflight.test.ts; tests/database/coach-metering.sh.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** No paid inference or release operator session was used. Actual candidate probe and pipeline attestation require the designated billing account and provider. Lead: Release operator.

**Original acceptance (VERIFIED NOW from the saved tracker):** Anonymous callers cannot reach the model client; repeated authorized probes are bounded; the release pipeline still verifies real inference through an operator-controlled path.

- Implementation: Move the paid probe to an authenticated operator action or protected release job, preferably POST with explicit authorization, short timeout, throttling, and an auditable result.
- Implementation: Leave public readiness endpoints passive and non-billable.
- Implementation: Reuse a recent trusted probe result where appropriate.
- Acceptance and testing: Anonymous callers cannot reach the model client
- Acceptance and testing: repeated authorized probes are bounded
- Acceptance and testing: the release pipeline still verifies real inference through an operator-controlled path.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-03 | Require account authorization and metering for photo inference

**VERIFIED NOW:** [Trello card #26](https://trello.com/c/3KSYPGjN) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/api/food/photo-estimate/route.ts`, `src/lib/coach/photo-network-limit.ts`, `supabase/migrations/20261120000200_photo_network_limit.sql`, `tests/database/coach-metering.sh`, `tests/unit/photo-estimate-route.test.ts`.

**REPORTED EARLIER (2026-11-20):** Provider check. Paid image analysis authenticates, bounds request bytes before parsing, and reserves/settles usage. Added a durable per-network throttle using a keyed digest of the trusted ingress address, on top of existing account/plan throttles. Missing network or provider prerequisites fail closed.

**REPORTED EARLIER, evidence:** src/app/api/food/photo-estimate/route.ts; src/lib/coach/photo-network-limit.ts; supabase/migrations/20261120000200_photo_network_limit.sql; tests/unit/photo-estimate-route.test.ts and photo-estimate.test.ts; tests/database/coach-metering.sh.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Enable only after staging has a reverse proxy that replaces the configured address header, secret, entitlements and tariffs; real provider billing and ingress behavior await staging. Lead: Platform engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Anonymous inference is denied; disabled photo mode never calls a model; authenticated calls reserve and record spend; oversized requests fail early and safely.

- Implementation: Require an authenticated account or a separately bounded deliberate demo policy, enforce request byte limits before expensive parsing, meter all image inference through the shared budget service, and apply account/IP throttles.
- Implementation: Keep the kill switch until those checks are tested.
- Acceptance and testing: Anonymous inference is denied
- Acceptance and testing: disabled photo mode never calls a model
- Acceptance and testing: authenticated calls reserve and record spend
- Acceptance and testing: oversized requests fail early and safely.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-06 | Fail closed on metering errors and reserve concurrent spend

**VERIFIED NOW:** [Trello card #29](https://trello.com/c/QppkF7qq) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/coach/client-store.ts`, `src/lib/coach/paid-usage.ts`, `src/lib/food/photo-estimate.ts`, `supabase/migrations/20261118090000_coach_paid_usage.sql`, `tests/database/coach-metering.sh`, `tests/unit/paid-usage.test.ts`.

**REPORTED EARLIER (2026-11-20):** Provider check. Plan/member locks and immutable provider-attempt holds gate spend before dispatch. Settlement charges once, accounting failures stop further output and ambiguous failures keep their hold. Chat retries and photo submissions use stable scoped reservation IDs to prevent a second dispatch against the same HTTP request.

**REPORTED EARLIER, evidence:** src/lib/coach/paid-usage.ts; src/lib/coach/client-store.ts; src/lib/food/photo-estimate.ts; supabase/migrations/20261118090000_coach_paid_usage.sql; tests/unit/paid-usage.test.ts; tests/database/coach-metering.sh.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** A real provider tariff/usage reconciliation is pending. Uncertain dispatched attempts deliberately retain the ceiling up to 24 hours; no live cost test was performed. Lead: Billing engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Injected read/write failures do not permit unmetered inference; simultaneous requests cannot collectively reserve more than the allowance; retries do not double charge.

- Implementation: Fail closed or enter a clearly bounded non-paid mode when metering cannot be read.
- Implementation: Reserve a conservative maximum per turn atomically, settle actual usage afterward, and release reservations on controlled failure.
- Implementation: Include retry/idempotency keys and report metering-write failures separately.
- Acceptance and testing: Injected read/write failures do not permit unmetered inference
- Acceptance and testing: simultaneous requests cannot collectively reserve more than the allowance
- Acceptance and testing: retries do not double charge.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## REL-02 | Pin native release checkout to the approved candidate commit

**VERIFIED NOW:** [Trello card #21](https://trello.com/c/AIrk4ZPo) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `.github/workflows/ios-testflight.yml`, `ios/fastlane/Fastfile`, `tests/unit/ci-release-gates.test.ts`, `tests/unit/release-build-provenance.test.ts`.

**REPORTED EARLIER (2026-11-20):** Device check. .github/workflows/ios-testflight.yml validates a full SHA, checks out that SHA and requires both an origin-branch ancestor and matching HEAD before any build. ios/fastlane/Fastfile also guards direct native beta builds against a dirty/mismatched checkout, writes the actual uploaded build number and provenance receipt, and CI preserves it.

**REPORTED EARLIER, evidence:** tests/unit/release-build-provenance.test.ts executes the workflow's checkout gate on a temporary Git repository and passes the bound SHA, rejects the mismatching dispatch checkout and rejects an unreferenced commit. tests/unit/ci-release-gates.test.ts checks sequencing and wiring. Static source preserves the App Store What to Test provenance markers.

**VERIFIED NOW, handoff disposition:** Candidate ancestry verified; no hosted binding, signed device or new upload.

**REPORTED EARLIER, remaining / proposed lead:** No signing, native build, upload or GitHub dispatch occurred. Map an authorized real workflow receipt to the processed App Store Connect build before closing its upload-evidence criterion. Lead: iOS release lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** A deliberate dispatch-ref/candidate mismatch either builds the approved candidate source or fails before build; uploaded build evidence records immutable source and deployment identities.

- Implementation: Pin checkout to the approved candidate SHA, validate input format and repository membership, and assert git rev-parse HEAD before testing/building.
- Implementation: Record both web and native provenance if intentionally different, with a documented compatibility contract.
- Acceptance and testing: A deliberate dispatch-ref/candidate mismatch either builds the approved candidate source or fails before build
- Acceptance and testing: uploaded build evidence records immutable source and deployment identities.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## REL-04 | Establish the newest installable TestFlight build and source provenance

**VERIFIED NOW:** [Trello card #23](https://trello.com/c/J6tjHdo1) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/RELEASE-RUNBOOK.md`.

**REPORTED EARLIER (2026-11-20):** Device check. docs/RELEASE-RUNBOOK.md records the dated release observations and exact App Store Connect/test-device provenance fields. New CI beta uploads will archive ios/build/reports/testflight-upload.json with the resolved build number, upload time, commit, immutable deployment and workflow IDs.

**REPORTED EARLIER, evidence:** Apple's historical invitation identifies 1.4.0 (202608120749) on August 12. The August 12 workflow was cancelled; the July 16 workflow succeeded. Neither run nor invitation establishes a current installation. Direct evidence links are in the release register.

**VERIFIED NOW, handoff disposition:** Not installable: newest Apple build expired 2026-11-10; no candidate upload (SERVICES.md).

**REPORTED EARLIER, remaining / proposed lead:** App Store Connect read access and an authorized tester device are needed to identify the newest processed, unexpired, group-assigned build and verify its fresh installation, shell binding, SHA and deployment. No upload, expiry or distribution was performed. Lead: iOS release lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** A tester-installable build has a complete provenance row and matches the intended candidate; uncertainty is removed through provider evidence rather than inferred from CI status.

- Implementation: Inspect App Store Connect build processing and tester groups with read-only access.
- Implementation: Record build/version, upload date, source SHA, immutable deployment ID and origin, and test device installation evidence.
- Implementation: Do not upload, expire, or redistribute builds as part of read-only inspection.
- Acceptance and testing: A tester-installable build has a complete provenance row and matches the intended candidate
- Acceptance and testing: uncertainty is removed through provider evidence rather than inferred from CI status.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## LEG-01 | Verify and secure legacy marketing-account email linkage

**VERIFIED NOW:** [Trello card #17](https://trello.com/c/NpDjRHfH) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `supabase/migrations/20261120110100_legacy_account_commerce.sql`, `tests/database/marketing-legacy-link.sql`.

**REPORTED EARLIER (2026-11-20):** Staging check. The canonical conditional migration supabase/migrations/20261120110100_legacy_account_commerce.sql checks auth.users for a current confirmed email with no pending change, scopes reads to linked owners, and guards existing ownership during concurrent linking. Verified Auth email changes supply the challenge for alternate addresses.

**REPORTED EARLIER, evidence:** PostgreSQL 17 disposable archived-native fixture tests/database/marketing-legacy-link.sql passed for normalized valid links, a different address, a pending change, unconfirmed identity and an existing conflicting owner. Clean and upgrade replay passed.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Confirm the deployed functions and Auth configuration in staging, owner acceptance of the linking policy, and audit historical linkage if the legacy function was active. Lead: Robby + product lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** Account A cannot link an email owned by B; changed/unverified/alternate email cases require the approved challenge; existing valid links remain intact.

- Implementation: Disable the RPC until its identity contract is verified, or derive the linked email exclusively from a verified authenticated identity and enforce existing ownership.
- Implementation: Use a secure challenge for linking an alternate email.
- Implementation: Audit previous link events if the function was active.
- Acceptance and testing: Account A cannot link an email owned by B
- Acceptance and testing: changed/unverified/alternate email cases require the approved challenge
- Acceptance and testing: existing valid links remain intact.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## LEG-02 | Separate Founding 100 reservation from entitlement activation

**VERIFIED NOW:** [Trello card #18](https://trello.com/c/G6Z3rxbE) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `tests/database/marketing-legacy-link.sql`.

**REPORTED EARLIER (2026-11-20):** Approval needed. The forward migration 20261120110100_legacy_account_commerce.sql reserves one position per confirmed account without changing its entitlement. Service-only grants deduplicate by provider, environment and event identity, record sandbox events without activating access, and reject manual grants pending an approved policy.

**REPORTED EARLIER, evidence:** Disposable PostgreSQL 17 tests/database/marketing-legacy-link.sql exercises duplicate reservations, capacity 100, no entitlement from reservation, and two identical trusted fixture grants producing one event and entitlement.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Founders must approve paid/promotion rules and product identifiers. Verify upstream signature or receipt validation with the real commerce provider in staging and review historic manual entitlements. Local ledger tests simulate an already-validated event. Lead: Founders + commerce lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** A normal reservation cannot activate a paid entitlement; verified grants are idempotent and auditable; capacity and duplicate reservation tests still pass.

- Implementation: Separate reservation from entitlement activation.
- Implementation: Require a verified provider event or an owner-authorized promotional grant with audit and eligibility rules.
- Implementation: Decide the actual commercial policy before changing database behavior.
- Acceptance and testing: A normal reservation cannot activate a paid entitlement
- Acceptance and testing: verified grants are idempotent and auditable
- Acceptance and testing: capacity and duplicate reservation tests still pass.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## MKT-02 | Deduplicate and rate-limit founder welcome emails

**VERIFIED NOW:** [Trello card #19](https://trello.com/c/2EUKUroF) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/FOUNDERS-SIGNUP.md`, `tests/database/marketing-signup.sql`.

**REPORTED EARLIER (2026-11-20):** Provider check. 20261120110000_marketing_signup_delivery.sql atomically throttles by hashed trusted caller and normalized recipient, stores a unique welcome job with the accepted signup and revokes direct guest capture. The route records the provider outcome separately using one idempotency key per job. docs/FOUNDERS-SIGNUP.md documents quotas and reconciliation.

**REPORTED EARLIER, evidence:** Local PostgreSQL 17 tests/database/marketing-signup.sql and marketing-welcome-race.sh validate independent quotas and exactly one welcome claim across concurrent database connections. Mocked signup and delivery tests verify one send, rate-limit responses and durable signup after delivery failure.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Validate trusted ingress and threshold suitability on the selected hosting platform, and provider delivery in owner-approved staging. Pending/failed jobs require operator reconciliation. No live messages sent. Lead: Marketing engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Duplicate requests do not resend; concurrent duplicates send at most once; limits cover both recipient and caller; no real email is sent in automated tests.

- Implementation: Validate first, apply measured rate limits and abuse protection, and send a welcome email only for a newly accepted signup or an explicitly rate-limited resend.
- Implementation: Use an idempotent email job/outbox and record delivery outcome separately from signup success.
- Acceptance and testing: Duplicate requests do not resend
- Acceptance and testing: concurrent duplicates send at most once
- Acceptance and testing: limits cover both recipient and caller
- Acceptance and testing: no real email is sent in automated tests.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-08 | Unify goal limits and confirm high-impact target changes

**VERIFIED NOW:** [Trello card #31](https://trello.com/c/xHhDEGYc) · P1 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/goal-target-policy.ts`, `supabase/migrations/20261120000100_goal_target_policy.sql`, `tests/database/coach-confirmations.sql`, `tests/unit/goal-target-policy.test.ts`.

**REPORTED EARLIER (2026-11-20):** Approval needed. Unified existing app limits across onboarding, settings, goal tools, server persistence and DB checks. Partial changes must satisfy the full plan. Approval text states fields and values. Activity adjustments stay within the ceiling and remain separate from the saved goal.

**REPORTED EARLIER, evidence:** src/lib/goal-target-policy.ts, macros.ts, goal-context.ts and coach/tools/goal-tools.ts; supabase/migrations/20261120000100_goal_target_policy.sql; tests/unit/goal-target-policy.test.ts; tests/database/coach-confirmations.sql.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Applied the existing product range of 1,200–7,000 kcal; founder/qualified clinical approval and review of historical values remain open. New checks are NOT VALID for historical rows. Lead: Founders + clinical reviewer.

**Original acceptance (VERIFIED NOW from the saved tracker):** All entry points share the same approved limits; contradictory targets are rejected; high-impact changes require a reviewable approval; boundary tests cover unsafe edge combinations.

- Implementation: Create one approved target policy used by onboarding, settings, tools, and persistence.
- Implementation: Require explicit server-bound confirmation for high-impact target changes.
- Implementation: Validate floor <= target <= ceiling and relevant profile constraints, with professional product/clinical review of the policy itself.
- Acceptance and testing: All entry points share the same approved limits
- Acceptance and testing: contradictory targets are rejected
- Acceptance and testing: high-impact changes require a reviewable approval
- Acceptance and testing: boundary tests cover unsafe edge combinations.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## OPS-01 | Support private GitHub source access in the build dashboard

**VERIFIED NOW:** [Trello card #42](https://trello.com/c/Na7dvC5a) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `tests/unit/release-observations.test.ts`, `tools/build-dashboard/README.md`, `tools/build-dashboard/lib/github.ts`, `tools/build-dashboard/proxy.ts`.

**REPORTED EARLIER (2026-11-20):** Approval needed. tools/build-dashboard/lib/github.ts fetches commits and private Contents API payloads server-side with a bearer token. tools/build-dashboard/proxy.ts and lib/data.ts require dashboard credentials and deny access by default. Commit history can render when a phase plan is absent. Dependencies and configuration are documented in tools/build-dashboard/README.md.

**REPORTED EARLIER, evidence:** A production build of the dashboard succeeded with dynamic authenticated pages. Local HTTP exercise returned 401 for anonymous / and /phase/1, 200 for a fixture-authenticated viewer with the expected missing-integration message and no password in HTML. tests/unit/release-observations.test.ts verifies an authenticated private-contents fixture, URL encoding and no request when token is absent.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Owner confirms intended audience and grants/renews read-only Contents on the specific private repository. Verify the real private GitHub App/token, deployed Vercel dashboard and provider integration inventory before changing repository visibility. No access or visibility changes were made. Lead: Robby + platform engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Private repository contents are read only by an approved server integration; anonymous dashboard access follows founder policy; no token is serialized to a browser.

- Implementation: Use authenticated server-side GitHub content access with a least-privilege integration, protect the dashboard if it exposes internal status, and test behavior when the repository becomes private.
- Implementation: Inventory Fly/Vercel/Actions access at the same time.
- Acceptance and testing: Private repository contents are read only by an approved server integration
- Acceptance and testing: anonymous dashboard access follows founder policy
- Acceptance and testing: no token is serialized to a browser.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## OPS-02 | Align tested and shipped dependency resolution and tool ownership

**VERIFIED NOW:** [Trello card #43](https://trello.com/c/eKCZfW8T) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `.github/workflows/tool-dependencies.yml`, `docs/WEB-VERIFICATION.md`, `tools/build-dashboard/package-lock.json`, `tools/pdf/package-lock.json`.

**REPORTED EARLIER (2026-11-20):** Provider check. Root CI, Docker installation/build/runtime and Vercel lock discovery now use the root npm lock and Node. The dashboard and offline PDF utility get their own reviewed locks and verification workflow.

**REPORTED EARLIER, evidence:** Dockerfile; package-lock.json; tools/build-dashboard/package-lock.json; tools/pdf/package-lock.json; .github/workflows/tool-dependencies.yml; docs/WEB-VERIFICATION.md; qa-dashboard-build.log passed; qa-pdf-fixture.pdf text verified with Mermaid Draft and Reviewed labels. Both nested npm ci installs passed.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** No Docker engine is available here. The Docker recipe is reviewed, but a built image and its running deployment identity still require an approved builder and deployment. Lead: Build engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** The production image dependency graph is traceable to the tested lockfile; nested utilities have documented installation/gates; CLI removal does not break generation workflows.

- Implementation: Choose an authoritative package-manager/lockfile policy for each deployable.
- Implementation: Prefer identical dependency resolution for tested and shipped web builds.
- Implementation: Move CLI-only packages to development or invoke pinned tooling deliberately.
- Implementation: Add separate ownership and scans for nested deployables without upgrading blindly.
- Acceptance and testing: The production image dependency graph is traceable to the tested lockfile
- Acceptance and testing: nested utilities have documented installation/gates
- Acceptance and testing: CLI removal does not break generation workflows.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-05 | Enforce parent ownership in child database relationships

**VERIFIED NOW:** [Trello card #34](https://trello.com/c/jvPgTVGk) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `tests/database/account-isolation.sql`, `tests/database/artifact-owner-relationships.sql`, `tests/unit/supabase-fitness-grocery-migration.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Forward migration validates composite owner keys across workout exercises, sets and groceries, and ties artifact owners and messages to the same conversation. Removing a conversation detaches its artifact metadata.

**REPORTED EARLIER, evidence:** 20261120001100_owner_relationships.sql, tests/unit/supabase-fitness-grocery-migration.test.ts, tests/database/account-isolation.sql, and clean/prior-candidate PostgreSQL migration/schema equivalence using synthetic rows. tests/database/artifact-owner-relationships.sql checks five validated foreign keys, a legitimate conversation/message/file and detachment on parent deletion.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** The named two-account direct Data API rejection checks and inspection of existing staging data remain unverified. Lead: Robby.

**Original acceptance (VERIFIED NOW from the saved tracker):** Forged cross-owner workout/grocery child links are rejected by the database; legitimate children remain usable; deleting a parent cannot unexpectedly affect another user’s linked child.

- Implementation: Enforce owner-consistent relationships with composite foreign keys or explicit parent-owner checks in WITH CHECK policies.
- Implementation: Include artifact conversation/message relationships where applicable.
- Implementation: Test direct Data API writes, not just repository-generated requests.
- Acceptance and testing: Forged cross-owner workout/grocery child links are rejected by the database
- Acceptance and testing: legitimate children remain usable
- Acceptance and testing: deleting a parent cannot unexpectedly affect another user’s linked child.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-06 | Preserve grocery source and category metadata through Coach changes

**VERIFIED NOW:** [Trello card #35](https://trello.com/c/VCxUp1nX) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/coach/tool-transaction.ts`, `supabase/migrations/20261120001400_coach_tool_transactions.sql`, `tests/database/coach-undo.sql`, `tests/unit/coach-mutation-persistence.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Coach grocery edits preserve the rich saved row, including recipe source, category, serving fields and original metadata. The authenticated client reloads full rows after a commit. Undo restores the original database snapshot.

**REPORTED EARLIER, evidence:** src/lib/coach/tool-transaction.ts and supabase/migrations/20261120001400_coach_tool_transactions.sql use the versioned grocery transaction. tests/database/coach-undo.sql checks source/category/classification/serving/vitamin fields after add/check and exact row restoration after undo. tests/unit/coach-mutation-persistence.test.ts verifies request mapping.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Staging browser filter and reload against a real persisted recipe-derived list remain unverified. Lead: QA + Robby.

**Original acceptance (VERIFIED NOW from the saved tracker):** Existing source/category/serving fields survive Coach add/check/undo; recipe filters still return the same original items after reload.

- Implementation: Preserve the authoritative rich item record and apply per-item commands or lossless patches.
- Implementation: Separate the model-facing projection from the persisted grocery schema.
- Implementation: Add a regression in which Coach adds an item to a recipe-derived list and leaves original metadata intact.
- Acceptance and testing: Existing source/category/serving fields survive Coach add/check/undo
- Acceptance and testing: recipe filters still return the same original items after reload.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DAT-08 | Persist expiring undo actions and workout sessions across workers

**VERIFIED NOW:** [Trello card #36](https://trello.com/c/tVBXBZ5X) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/coach/tool-transaction.ts`, `src/lib/coach/tools/workout-tools.ts`, `tests/database/coach-undo.sql`, `tests/database/log-transactions.sql`, `tests/unit/tools.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Workout plans, active sessions and tool receipts persist in owner/conversation-scoped tables with one-day expiry. Sessions and end-workout writes use the same transaction with version locking. Signed-in undo reads the existing five-minute owner/conversation receipt and rejects changed state. Preview has only per-turn memory.

**REPORTED EARLIER, evidence:** 20261120001400_coach_tool_transactions.sql, src/lib/coach/tool-transaction.ts and src/lib/coach/tools/workout-tools.ts. tests/database/log-transactions.sql independently queries durable session state and replays a request with one recorded audit. tests/database/coach-undo.sql exercises expiration and stale revisions; tests/unit/tools.test.ts exercises plan/start/log/end.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Multi-worker routing on a deployed serverless target and mobile session restoration have not been observed. Lead: Platform engineer + QA.

**Original acceptance (VERIFIED NOW from the saved tracker):** An action still behaves correctly after a simulated worker restart or routing to a second instance; expired actions return an honest recoverable state.

- Implementation: Persist short-lived pending actions and sessions in a user-scoped durable store with expiration and versioning, or explicitly narrow the UI promise until that is available.
- Implementation: Enforce ownership for plan lookups and make retries idempotent.
- Acceptance and testing: An action still behaves correctly after a simulated worker restart or routing to a second instance
- Acceptance and testing: expired actions return an honest recoverable state.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## OPS-03 | Make essential persistence failures visible and retryable

**VERIFIED NOW:** [Trello card #44](https://trello.com/c/yn2rnRK3) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/coach/persistence.ts`, `src/lib/coach/tool-transaction.ts`, `tests/database/coach-incident-outbox.sql`, `tests/database/log-transactions.sql`, `tests/unit/coach-mutation-persistence.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Essential Coach writes propagate failure, action and audit commit together and retries reuse receipts. Goal/history and provider summaries are atomic. Turn history uses deterministic per-role message IDs. Noncritical sanitized provider telemetry enters an idempotent database outbox retried on subsequent audit writes.

**REPORTED EARLIER, evidence:** src/lib/coach/persistence.ts, src/lib/coach/tool-transaction.ts, migrations 20261120001400 through 20261120001600. tests/unit/coach-mutation-persistence.test.ts and coach-turn-confirmation.test.ts exercise failed-save outcomes. tests/database/log-transactions.sql checks durable replay and receipt/audit cardinality. tests/database/coach-incident-outbox.sql forces an unavailable telemetry sink, then verifies one sanitized delivery on recovery.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** No production telemetry backend or staging failure injection was used. If the database itself is unavailable before enqueue, only sanitized process logging remains possible. Lead: Platform engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Injected database failures produce the approved degraded or failed outcome; essential actions never silently lose required records; retries can be traced and do not duplicate events.

- Implementation: Define which writes are essential for committing an action and which are recoverable background work.
- Implementation: Use durable outbox/retry handling for noncritical events, report action persistence failures honestly, and add monitoring/correlation IDs without logging sensitive raw payloads.
- Acceptance and testing: Injected database failures produce the approved degraded or failed outcome
- Acceptance and testing: essential actions never silently lose required records
- Acceptance and testing: retries can be traced and do not duplicate events.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## PRD-02 | Remove sample activity from authenticated user timelines

**VERIFIED NOW:** [Trello card #46](https://trello.com/c/Pcux62vP) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/app/activity/page.tsx`, `tests/unit/activity-timeline.test.ts`.

**REPORTED EARLIER (2026-11-20):** Staging check. Activity renders the illustrative dashboard only for explicit preview. The authenticated timeline shows the active owner's persisted workouts and activities or loading, empty and failure states.

**REPORTED EARLIER, evidence:** src/app/app/activity/page.tsx and tests/unit/activity-timeline.test.ts render an empty user, populated owner, owner transition and preview.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** A staging-device walkthrough with independently populated accounts remains unverified. Lead: QA + Robby.

**Original acceptance (VERIFIED NOW from the saved tracker):** An empty authenticated account shows no sample activity; a populated account shows only its own events; preview still demonstrates the intended flow clearly.

- Implementation: Limit the sample timeline to explicit preview sessions.
- Implementation: For real accounts, derive timeline items from actual persisted events or render a helpful empty state.
- Implementation: Preserve source labels for actual estimates and disconnected signals.
- Acceptance and testing: An empty authenticated account shows no sample activity
- Acceptance and testing: a populated account shows only its own events
- Acceptance and testing: preview still demonstrates the intended flow clearly.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-10 | Restrict preview host matching to exact approved hosts

**VERIFIED NOW:** [Trello card #47](https://trello.com/c/f0rfSWKd) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/preview-session.ts`, `tests/unit/preview-session.test.ts`.

**REPORTED EARLIER (2026-11-20):** Verified locally. Local development matches only localhost, 127.0.0.1 and bracketed IPv6 loopback with a valid optional port. Deployed review requires an explicit server flag and production always excludes preview. Enablement on a development process does not admit lookalike hostnames.

**REPORTED EARLIER, evidence:** Targeted tests passed for exact and lookalike names, invalid ports, IPv6, deployed opt-in, public-only flags and production exclusion. See src/lib/preview-session.ts, tests/unit/preview-session.test.ts and identity-vitest.log.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Local acceptance covered. Actual deployment environment and real account configuration remain under the staging owner. Lead: Platform engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Only the exact approved loopback hosts match locally; lookalike names fail; deployed preview requires explicit configuration; real account routes remain user authenticated.

- Implementation: Parse and compare an exact allowed local hostname, account for port and IPv6 loopback explicitly, and make deployed preview opt-in through trusted configuration.
- Implementation: Keep preview identity separate from authenticated identity.
- Acceptance and testing: Only the exact approved loopback hosts match locally
- Acceptance and testing: lookalike names fail
- Acceptance and testing: deployed preview requires explicit configuration
- Acceptance and testing: real account routes remain user authenticated.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## TST-02 | Repair stale Coach and workout browser-test selectors

**VERIFIED NOW:** [Trello card #48](https://trello.com/c/jtffrPmu) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · see the implementation/evidence description below and the pinned candidate.

**REPORTED EARLIER (2026-11-20):** Verified locally. Coach measures only the two meal actions in the plate artifact. Workout tests share a filtered results-table assertion across anonymous preview, authenticated controls and direct links. It checks the destination and every returned row's body part and workout type.

**REPORTED EARLIER, evidence:** The original Coach (320/430px) and workout-filter scenarios both passed on the compiled milestone, Chromium, local preview (10.2s). In an isolated browser harness, forcing the meal grid to two columns failed the original mealsStacked assertion; inserting a lower-body workout among the filtered rows failed the original expected Upper body cell assertion. See selector-regressions.log, selectors-built-baseline.log and selectors-built-mutated.log.

**VERIFIED NOW, handoff disposition:** Fresh preview browser gate failed seven named checks, including Coach and workout selectors. See TESTS.md.

**REPORTED EARLIER, remaining / proposed lead:** All card acceptance checks passed locally. The additional signed-in staging variant requires a dedicated staging account. Lead: QA lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** Both original scenarios pass with precise selectors, and intentional meal-grid or workout-filter regressions still fail. No source UI change is required merely to satisfy the stale selectors.

- Implementation: Scope meal assertions to the actual meal list/cards and workout assertions to the intended result region or uniquely named action.
- Implementation: Retain containment, touch target, focus, and behavior assertions.
- Implementation: Re-run these exact failures before broadening test runs.
- Acceptance and testing: Both original scenarios pass with precise selectors, and intentional meal-grid or workout-filter regressions still fail. No source UI change is required merely to satisfy the stale selectors.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## TST-03 | Separate preview staging live-provider and candidate test suites

**VERIFIED NOW:** [Trello card #49](https://trello.com/c/S18PWHWa) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/WEB-VERIFICATION.md`, `tests/helpers/suite-setup.ts`, `tests/helpers/suites.ts`, `tests/unit/browser-suite-selection.test.ts`.

**REPORTED EARLIER (2026-11-20):** Provider check. Configured explicit preview, mock, bounded mobile, staging, paid live and candidate browser selections. The live suite authenticates the dedicated account and uses the running target’s normal provider capability. Missing account or capability blocks the suite. Candidate checks read real account activity and distinguish the populated and empty dashboard; the credential-free mobile suite retains the sample-specific checks.

**REPORTED EARLIER, evidence:** tests/helpers/suites.ts; tests/helpers/suite-setup.ts; tests/unit/browser-suite-selection.test.ts; docs/WEB-VERIFICATION.md; qa-unit.log (26 suite/provider unit checks passed); qa-staging-blocked.log. Dedicated test collections can be enumerated with --list. qa-suite-counts.log lists 37 preview, five mock, 19 mobile, 42 staging, 12 normal live and 21 candidate cases on Chromium. Six extra funded benchmark cases require explicit selection. qa-ci-unit.log passed 35 checks. After correcting stale budget and signed-out workout fixtures, all five mock cases passed against the production app (qa-exact-mock-verified.log). Screenshots now go to each test’s result directory. The corrected mode selection still lists 21 Chromium candidate cases and 19 mobile cases (candidate-suite-selection.log and mobile-suite-selection.log). The independent milestone WebKit mobile run passed 19/19.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Hosted staging, funded live provider and the signed native candidate still require a provisioned environment and authorized accounts. A successful preview run supplies no evidence for those modes. Lead: QA lead + release lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** Each suite documents its inputs and side effects; preview runs are credential free; real persistence tests still demand real dedicated accounts; summary distinguishes passed, failed, skipped, and blocked.

- Implementation: Separate preview, deterministic/mock, authenticated staging, live-provider, and candidate/native projects.
- Implementation: Resolve provider test capability consistently with runtime configuration.
- Implementation: Provide safe setup and explicit blocked outcomes without weakening the release-account requirement.
- Acceptance and testing: Each suite documents its inputs and side effects
- Acceptance and testing: preview runs are credential free
- Acceptance and testing: real persistence tests still demand real dedicated accounts
- Acceptance and testing: summary distinguishes passed, failed, skipped, and blocked.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DOC-01 | Publish current setup environment and release documentation

**VERIFIED NOW:** [Trello card #37](https://trello.com/c/sjPhclDU) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/ENVIRONMENT.md`, `docs/RELEASE-RUNBOOK.md`, `tests/unit/maintained-doc-links.test.ts`.

**REPORTED EARLIER (2026-11-20):** Provider check. README.md now indexes local setup, the database manifest, release and verification guides and dashboard. docs/ENVIRONMENT.md lists owner/scope/defaults, docs/RELEASE-RUNBOOK.md separates current topology and live/historical release evidence, and AGENTS.md, memory.md and both historical app maps direct readers to current material.

**REPORTED EARLIER, evidence:** tests/unit/maintained-doc-links.test.ts checks all local links in the maintained onboarding/release documents and checks named root application environment variables against the reference. The checkout's typecheck and focused unit suite passed. Credential-free tests and separate hosted requirements are documented.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Use the final combined CI/local checks for the release candidate. Environment owners must confirm hosted configuration, App Store inventory and rollback evidence before making a live readiness claim. Historical reports preserve their original evidence. Lead: Release lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** A new developer can run the credential-free suite from the README; every environment variable has owner/scope/default guidance; release claims link to current evidence; obsolete documents cannot be mistaken for migration instructions.

- Implementation: Create a current README, sanitized environment templates, topology/release runbook, and a dated verified-status register.
- Implementation: Label historical reports as historical without rewriting their evidence.
- Implementation: Add a document index and machine-checked links.
- Implementation: Do not paste secrets into examples or these reports.
- Acceptance and testing: A new developer can run the credential-free suite from the README
- Acceptance and testing: every environment variable has owner/scope/default guidance
- Acceptance and testing: release claims link to current evidence
- Acceptance and testing: obsolete documents cannot be mistaken for migration instructions.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## IOS-01 | Decide and document the web-first versus native iOS roadmap

**VERIFIED NOW:** [Trello card #38](https://trello.com/c/R5YZcjG9) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/RELEASE-RUNBOOK.md`, `ios/FuelWellApp/Sources/FuelWellApp.swift`, `ios/project.yml`.

**REPORTED EARLIER (2026-11-20):** Approval needed. docs/RELEASE-RUNBOOK.md maps the current web-first acceptance scope to the shipping app dependency graph, reachable web surfaces, shell navigation and retained future native packages.

**REPORTED EARLIER, evidence:** ios/FuelWellApp/Sources/FuelWellApp.swift launches the validated web shell. ios/project.yml shows that the app directly consumes DesignSystem; the native tab, HealthKit, native nutrition and subscription packages are documented separately. The candidate gate targets the bound web and shell paths.

**VERIFIED NOW, handoff disposition:** ios/project.yml still links DesignSystem for the shipping application; simulator Debug build passed. Roadmap is a founder decision.

**REPORTED EARLIER, remaining / proposed lead:** Founder approval of the longer-term native roadmap and acceptance of the reachable candidate on a Mac/iPhone remain outstanding. No prototype was removed. Lead: Founders + iOS lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** Every claimed feature maps to a reachable shipping screen or is explicitly marked future/native-only; release gates measure the launched path.

- Implementation: Record an explicit web-first/native migration decision, define the actual shipping dependency graph, and label native-only assets accordingly.
- Implementation: Keep or archive them based on a reviewed plan.
- Implementation: Test the shell and reachable web experience as the current product.
- Acceptance and testing: Every claimed feature maps to a reachable shipping screen or is explicitly marked future/native-only
- Acceptance and testing: release gates measure the launched path.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## IOS-02 | Keep external navigation outside the release-bound WKWebView

**VERIFIED NOW:** [Trello card #39](https://trello.com/c/cxmqWLld) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `ios/FuelWellApp/Sources/FuelWellShellRouting.swift`, `ios/FuelWellApp/Tests/FuelWellShellRoutingTests.swift`, `tests/unit/release/native-auth-bridge.test.ts`.

**REPORTED EARLIER (2026-11-20):** Device check. ios/FuelWellApp/Sources/FuelWellShellRouting.swift restricts navigation to the bound origin, about:blank and explicit external schemes. FuelWellWebView.swift applies this policy before downloads, verifies response origin, and opens external origins only for deliberate links from the main frame. The integrated ASWebAuthenticationSession handles supported OAuth callbacks.

**REPORTED EARLIER, evidence:** ios/FuelWellApp/Tests/FuelWellShellRoutingTests.swift exercises allowed/denied schemes, origin separation, native OAuth and return routing. tests/unit/release/native-auth-bridge.test.ts covers the web half of the callback bridge. No real OAuth login was attempted.

**VERIFIED NOW, handoff disposition:** Unsigned simulator build passed. OAuth, back navigation and links on a signed phone not verified.

**REPORTED EARLIER, remaining / proposed lead:** Run Swift tests on Xcode and verify same-origin, external/new-window, blocked scheme, return/back, cancelled/successful OAuth and download behavior on a real iPhone with dedicated OAuth accounts. Lead: iOS engineer + QA.

**Original acceptance (VERIFIED NOW from the saved tracker):** Same-origin links remain in-app; external links and new-window links use the agreed browser behavior; OAuth/back/return and denied URLs are tested on a real iPhone.

- Implementation: Keep approved app navigation in WKWebView and open ordinary external origins through an intentional external browser policy.
- Implementation: Use a platform-appropriate authentication session for OAuth where necessary.
- Implementation: Design explicit callback and return behavior rather than broadly allowing every origin.
- Acceptance and testing: Same-origin links remain in-app
- Acceptance and testing: external links and new-window links use the agreed browser behavior
- Acceptance and testing: OAuth/back/return and denied URLs are tested on a real iPhone.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## MKT-01 | Validate marketing signup payloads and handle malformed JSON safely

**VERIFIED NOW:** [Trello card #40](https://trello.com/c/1rUW1uQ7) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/app/api/signup/route.ts`, `tests/unit/founders-signup.test.ts`.

**REPORTED EARLIER (2026-11-20):** Verified locally. src/app/api/signup/route.ts uses shared bounded JSON ingestion, strict field types and lengths, normalized email, enumerated sources and stable 400 responses before clients are created. The marketing form reflects length limits and day-log mutations use the shared parser.

**REPORTED EARLIER, evidence:** tests/unit/founders-signup.test.ts passes invalid syntax, primitives, arrays, oversized body and fields, wrong field types, unexpected keys, source values, normalized emails and ordinary signup. No provider traffic.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** No additional local acceptance criterion. Hosted rollout follows normal migration and deployment verification. Lead: Marketing engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** null, arrays, numeric strings, oversized fields, invalid JSON, and unexpected objects return controlled responses; ordinary signups remain compatible.

- Implementation: Use a bounded object schema for signup and a shared safe JSON parser for API handlers.
- Implementation: Validate string lengths, source values, and email shape before creating provider clients.
- Implementation: Return stable 400 responses without raw internal exception details.
- Acceptance and testing: null, arrays, numeric strings, oversized fields, invalid JSON, and unexpected objects return controlled responses
- Acceptance and testing: ordinary signups remain compatible.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## MKT-03 | Replace stale founder welcome dates and approve recipient settings

**VERIFIED NOW:** [Trello card #41](https://trello.com/c/jrjwy58z) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/lib/email.ts`, `tests/unit/__snapshots__/founders-email.test.ts.snap`, `tests/unit/founders-email.test.ts`.

**REPORTED EARLIER (2026-11-20):** Approval needed. The undated Founders welcome email is covered by an HTML/plain-text snapshot. src/lib/email.ts requires an explicitly configured sender, uses opt-in reply-to and CC, excludes duplicate recipients, and retains the evergreen opening notice.

**REPORTED EARLIER, evidence:** tests/unit/founders-email.test.ts passes all four mock-provider tests for snapshot, stale dates, sender, default and configured recipients, and idempotency key. Snapshot in tests/unit/__snapshots__/founders-email.test.ts.snap.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Founders need to approve the actual offer and copy, sender identity, reply-to and any CC disclosure. An approved staging recipient must verify delivery. Lead: Founders + marketing lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** Rendered HTML and text contain current approved copy and correct recipient handling; stale calendar promises are removed.

- Implementation: Have the founders approve current launch/campaign copy, centralize campaign dates, and test the generated email snapshot.
- Implementation: Verify sender/reply/CC behavior through the approved test environment rather than sending live messages as an audit action.
- Acceptance and testing: Rendered HTML and text contain current approved copy and correct recipient handling
- Acceptance and testing: stale calendar promises are removed.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## PRD-01 | Define production barcode photo and nutrition data provenance

**VERIFIED NOW:** [Trello card #45](https://trello.com/c/Ik9KjOJx) · P2 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/components/log/photo-estimate-review.tsx`, `src/lib/food/barcode-adapter.ts`, `src/lib/recipes-data.ts`, `tests/smoke.spec.ts`, `tests/unit/seed-data-verifier.test.ts`.

**REPORTED EARLIER (2026-11-20):** Approval needed. Synthetic barcode matches are labelled as samples and unknown codes stay unknown. Photo candidates show database-serving uncertainty, require explicit review and omit fabricated confidence percentages. Saved meal items retain their original nutrition source. Catalog tests cover duplicate names/IDs, serving units and bounds, and selected recipe allergens.

**REPORTED EARLIER, evidence:** src/lib/food/barcode-adapter.ts and photo-estimate.ts; src/components/log/photo-estimate-review.tsx and logged-meals.tsx; src/lib/recipes-data.ts and food-database.ts; tests/unit/seed-data-verifier.test.ts, barcode-adapter.test.ts and photo-estimate.test.ts; tests/smoke.spec.ts. Chromium reviewed-portion barcode save/reload and photo draft save passed in board-evidence/coach-ui-verified.log. Both views were captured at 390 and 1280px in board-evidence/coach-{barcode,photo}-{390,1280}.png.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** No real barcode provider or licensed retail source was selected. Representative market-code coverage, third-party source validation and a qualified comprehensive recipe/allergen review remain open. Lead: Product lead + nutrition reviewer.

**Original acceptance (VERIFIED NOW from the saved tracker):** Representative real product codes work through the chosen provider; unknowns stay unknown; no image estimate is auto-saved or presented as verified measurement; source and portion uncertainty remain visible.

- Implementation: Label the seed adapter honestly, choose a real barcode data provider if required, preserve nutrition sources, and keep explicit photo review before save.
- Implementation: Validate curated datasets and generated variants for duplicates, allergens, units, and plausibility.
- Implementation: Treat provider acquisition/licensing as a separate product dependency.
- Acceptance and testing: Representative real product codes work through the chosen provider
- Acceptance and testing: unknowns stay unknown
- Acceptance and testing: no image estimate is auto-saved or presented as verified measurement
- Acceptance and testing: source and portion uncertainty remain visible.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DES-01 | Document scoped theme ownership and component-state baselines

**VERIFIED NOW:** [Trello card #50](https://trello.com/c/zGlurWPn) · P3 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `docs/THEME-OWNERSHIP.md`, `tests/theme-ownership.spec.ts`.

**REPORTED EARLIER (2026-11-20):** Verified locally. Named token owners/scopes for marketing, v2, product/preview and native; reconciled the reference palette’s macro and mono entries. Captured compact and desktop Daily Review disclosure states and added color-scope, keyboard and indicator-image comparisons.

**REPORTED EARLIER, evidence:** docs/THEME-OWNERSHIP.md; docs/ui-loop/daily-review-states; tests/theme-ownership.spec.ts; tests/theme-ownership.spec.ts-snapshots. Optimized preview screening passed all 37 browser cases, including exact scoped colors, disclosure indicator pixels, focus, and keyboard activation at 320 and 1280 px. Generated Swift tokens passed the native theme drift check. See browser-preview.log, screening-preview.log and qa-native-theme.log.

**VERIFIED NOW, handoff disposition:** 1280px Daily Review disclosure image differed by one pixel in width. Do not auto-update baseline.

**REPORTED EARLIER, remaining / proposed lead:** Local synthetic preview evidence covers this focused component and the selected marketing/product routes. It does not establish running deployment parity or brand-owner approval of a wider redesign. Lead: Design lead.

**Original acceptance (VERIFIED NOW from the saved tracker):** Each token layer has an owner and intended routes; marketing changes do not alter /app or /preview; focused visual regressions cover desktop and compact mobile.

- Implementation: Document canonical tokens by surface, remove genuinely unused/contradictory definitions, and add component-state examples and visual baselines for reachable product components.
- Implementation: Defer broad restyling until the release/privacy/data issues are addressed.
- Acceptance and testing: Each token layer has an owner and intended routes
- Acceptance and testing: marketing changes do not alter /app or /preview
- Acceptance and testing: focused visual regressions cover desktop and compact mobile.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DEV-01 | Extract cohesive feature modules after regression coverage exists

**VERIFIED NOW:** [Trello card #51](https://trello.com/c/QWquwivh) · P3 · candidate `5c2ef45d101ad709450de6080d32479d3a9e0877` · `src/components/daily-detail/daily-review-section.tsx`, `src/components/daily-detail/detail-surfaces.tsx`, `tests/daily-review-ledger.spec.ts`.

**REPORTED EARLIER (2026-11-20):** Verified locally. Extracted the covered Daily Review disclosure from the 1,300-line daily detail UI without rewriting its semantics or transitions. The parent retains orchestration and passes its current open state.

**REPORTED EARLIER, evidence:** src/components/daily-detail/daily-review-section.tsx; src/components/daily-detail/detail-surfaces.tsx; tests/daily-review-ledger.spec.ts. The optimized Chromium preview run passed the seven responsive ledger tests and both focused disclosure tests. The phone ledger tests wait for the real client media-query state before activating controls. See browser-preview.log and screening-preview.log.

**VERIFIED NOW, handoff disposition:** No independent card-specific acceptance was run today. Carry the November disposition forward as provisional, not complete.

**REPORTED EARLIER, remaining / proposed lead:** Focused source and preview scope only. No broad feature rewrite is required. Lead: App engineer.

**Original acceptance (VERIFIED NOW from the saved tracker):** The selected feature can be changed with focused tests and a small reviewable diff; behavior and accessibility remain stable. This is optional maintainability work, not an immediate release blocker.

- Implementation: After behavior is covered, extract cohesive feature hooks, validation/domain services, and small view sections along actual change boundaries.
- Implementation: Keep data generators separate.
- Implementation: Start with the module touched by a funded remediation rather than launching a repository-wide refactor.
- Acceptance and testing: The selected feature can be changed with focused tests and a small reviewable diff
- Acceptance and testing: behavior and accessibility remain stable. This is optional maintainability work, not an immediate release blocker.
- Acceptance and testing: Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
