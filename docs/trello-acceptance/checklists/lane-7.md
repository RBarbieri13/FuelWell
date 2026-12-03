# Lane 7 checklist: Release, iOS and CI

Checklist text is verbatim from the 2026-11-20 board export. It carries no claim about whether an item is done.

## REL-01 | Restore verified immutable iOS release manifests (P0)

Where to start looking (pointers only, not evidence): `docs/RELEASE-RUNBOOK.md`, `ios/FuelWellApp/Tests/ReleaseManifestTests.swift`, `tests/unit/release-build-provenance.test.ts`, `tests/unit/release-manifest.test.ts`

- `REL-01.01` [implementation] Inspect the failing immutable deployment logs and metadata, identify the authoritative source SHA, and supply release metadata through a reproducible deployment process.
- `REL-01.02` [implementation] Keep validation fail closed.
- `REL-01.03` [implementation] If the existing immutable artifact cannot be repaired without redeployment, create a new immutable candidate and update the release evidence rather than fabricating the old identity.
- `REL-01.04` [acceptance] Manifest HTTP 200 on the intended immutable origin
- `REL-01.05` [acceptance] all six fields match the source and native binding
- `REL-01.06` [acceptance] candidate gate rejects a deliberate mismatch
- `REL-01.07` [acceptance] rollback target documented.
- `REL-01.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## REL-02 | Pin native release checkout to the approved candidate commit (P1)

Where to start looking (pointers only, not evidence): `.github/workflows/ios-testflight.yml`, `tests/unit/ci-release-gates.test.ts`, `tests/unit/release-build-provenance.test.ts`

- `REL-02.01` [implementation] Pin checkout to the approved candidate SHA, validate input format and repository membership, and assert git rev-parse HEAD before testing/building.
- `REL-02.02` [implementation] Record both web and native provenance if intentionally different, with a documented compatibility contract.
- `REL-02.03` [acceptance] A deliberate dispatch-ref/candidate mismatch either builds the approved candidate source or fails before build
- `REL-02.04` [acceptance] uploaded build evidence records immutable source and deployment identities.
- `REL-02.05` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## REL-04 | Establish the newest installable TestFlight build and source provenance (P1)

Where to start looking (pointers only, not evidence): `docs/RELEASE-RUNBOOK.md`

- `REL-04.01` [implementation] Inspect App Store Connect build processing and tester groups with read-only access.
- `REL-04.02` [implementation] Record build/version, upload date, source SHA, immutable deployment ID and origin, and test device installation evidence.
- `REL-04.03` [implementation] Do not upload, expire, or redistribute builds as part of read-only inspection.
- `REL-04.04` [acceptance] A tester-installable build has a complete provenance row and matches the intended candidate
- `REL-04.05` [acceptance] uncertainty is removed through provider evidence rather than inferred from CI status.
- `REL-04.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## IOS-01 | Decide and document the web-first versus native iOS roadmap (P2)

Where to start looking (pointers only, not evidence): `docs/RELEASE-RUNBOOK.md`, `ios/FuelWellApp/Sources/FuelWellApp.swift`, `ios/project.yml`

- `IOS-01.01` [implementation] Record an explicit web-first/native migration decision, define the actual shipping dependency graph, and label native-only assets accordingly.
- `IOS-01.02` [implementation] Keep or archive them based on a reviewed plan.
- `IOS-01.03` [implementation] Test the shell and reachable web experience as the current product.
- `IOS-01.04` [acceptance] Every claimed feature maps to a reachable shipping screen or is explicitly marked future/native-only
- `IOS-01.05` [acceptance] release gates measure the launched path.
- `IOS-01.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## IOS-02 | Keep external navigation outside the release-bound WKWebView (P2)

Where to start looking (pointers only, not evidence): `ios/FuelWellApp/Sources/FuelWellShellRouting.swift`, `ios/FuelWellApp/Tests/FuelWellShellRoutingTests.swift`, `tests/unit/release/native-auth-bridge.test.ts`

- `IOS-02.01` [implementation] Keep approved app navigation in WKWebView and open ordinary external origins through an intentional external browser policy.
- `IOS-02.02` [implementation] Use a platform-appropriate authentication session for OAuth where necessary.
- `IOS-02.03` [implementation] Design explicit callback and return behavior rather than broadly allowing every origin.
- `IOS-02.04` [acceptance] Same-origin links remain in-app
- `IOS-02.05` [acceptance] external links and new-window links use the agreed browser behavior
- `IOS-02.06` [acceptance] OAuth/back/return and denied URLs are tested on a real iPhone.
- `IOS-02.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## OPS-01 | Support private GitHub source access in the build dashboard (P2)

Where to start looking (pointers only, not evidence): `tests/unit/release-observations.test.ts`, `tools/build-dashboard/README.md`, `tools/build-dashboard/lib/github.ts`, `tools/build-dashboard/proxy.ts`

- `OPS-01.01` [implementation] Use authenticated server-side GitHub content access with a least-privilege integration, protect the dashboard if it exposes internal status, and test behavior when the repository becomes private.
- `OPS-01.02` [implementation] Inventory Fly/Vercel/Actions access at the same time.
- `OPS-01.03` [acceptance] Private repository contents are read only by an approved server integration
- `OPS-01.04` [acceptance] anonymous dashboard access follows founder policy
- `OPS-01.05` [acceptance] no token is serialized to a browser.
- `OPS-01.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## OPS-02 | Align tested and shipped dependency resolution and tool ownership (P2)

Where to start looking (pointers only, not evidence): `.github/workflows/tool-dependencies.yml`, `docs/WEB-VERIFICATION.md`, `tools/build-dashboard/package-lock.json`, `tools/pdf/package-lock.json`

- `OPS-02.01` [implementation] Choose an authoritative package-manager/lockfile policy for each deployable.
- `OPS-02.02` [implementation] Prefer identical dependency resolution for tested and shipped web builds.
- `OPS-02.03` [implementation] Move CLI-only packages to development or invoke pinned tooling deliberately.
- `OPS-02.04` [implementation] Add separate ownership and scans for nested deployables without upgrading blindly.
- `OPS-02.05` [acceptance] The production image dependency graph is traceable to the tested lockfile
- `OPS-02.06` [acceptance] nested utilities have documented installation/gates
- `OPS-02.07` [acceptance] CLI removal does not break generation workflows.
- `OPS-02.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## TST-01 | Add required web pull-request quality checks (P1)

Where to start looking (pointers only, not evidence): `.github/workflows/root-web-ci.yml`, `.github/workflows/web-staging.yml`, `docs/WEB-VERIFICATION.md`

- `TST-01.01` [implementation] Add a web CI job on relevant pull requests with a credential-free suite, plus a separately protected staging suite for authenticated workflows.
- `TST-01.02` [implementation] Make the appropriate job required through owner-managed branch protection.
- `TST-01.03` [implementation] Keep deployment separate from verification.
- `TST-01.04` [acceptance] A web-only PR runs the required checks
- `TST-01.05` [acceptance] a failing browser or type check blocks merge
- `TST-01.06` [acceptance] missing live credentials are reported as a separate blocked job, not silently counted as passes.
- `TST-01.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## SEC-01 | Triage and upgrade vulnerable production dependencies (P1)

Where to start looking (pointers only, not evidence): `docs/DEPENDENCY-REVIEW.md`

- `SEC-01.01` [implementation] Triage each advisory against the actual deployment, then upgrade Next.js and compatible dependencies on an isolated branch.
- `SEC-01.02` [implementation] Remove or relocate CLI-only packages from production declarations where practical.
- `SEC-01.03` [implementation] Use explicit reviewed upgrades and regenerate the authoritative lockfile; do not apply a blanket force fix.
- `SEC-01.04` [implementation] Re-run all gates and verify the deployed version.
- `SEC-01.05` [acceptance] Advisory register includes applicability and disposition for every critical/high entry
- `SEC-01.06` [acceptance] targeted upgrades pass unit, build, authenticated regressions, and mobile checks
- `SEC-01.07` [acceptance] production artifact uses the reviewed lockfile.
- `SEC-01.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
