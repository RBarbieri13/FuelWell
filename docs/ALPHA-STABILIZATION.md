> Historical document, dated 2026-11-18. Not current instructions. Use the [current setup and release index](../README.md) for setup, migration and release decisions.
> For database changes use the [migration manifest](SUPABASE-MIGRATION-MANIFEST.md).

# FuelWell alpha stabilization

## Source of record

The active product source is RBarbieri13/FuelWell. The root Next.js app supplies the web interface. The iOS entry point in `ios/FuelWellApp/Sources/FuelWellApp.swift` loads that interface through `FuelWellWebView`. The package and iOS project both name version 1.4.0. A version number alone cannot identify an installable build.

| Source | Revision or identifier | Status |
| --- | --- | --- |
| GitHub main | `edb3707908d17f974271fb3317b9817e5bdd9440` | Public default branch, including four commits after divergence for the Founders site and marketing design |
| App Store release branch | `release/fuelwell-appstore-20260809` at `e5ffaeac022528f0f799c4b2cd7c92d07efccd5f` | 54 commits beyond the common base |
| Integration | `stabilization/consultant-integration-20261118` | Merge `d3e92660b5bbab5eb81fd980a1028024a4bb845f` retains both original histories. The handoff identifies the tested tip. |
| Earlier stabilization checkpoint | `9ddadcdb` | Unavailable in the accessible repos, saved files and bundles. Source changes here were reconstructed against the two verified parents. Byte-for-byte equivalence is unknown. |
| Previously offered TestFlight build | 1.4.0 (202608120749) for iOS | Apple’s August 12 invitation identifies this build. Its 90-day test window has elapsed. A current install or newer build has not been verified. |

The handoff includes a row per GitHub branch and PR, the full release-commit list and an archive index. Open PRs #105 and #108 propose changes to historical native SwiftUI screens. The shipped web shell does not use them. Their source heads are preserved. Public offer prices, signup behavior and useful historical documentation were recovered separately. Work that never reached any accessible Git ref or handoff remains unknown.

## Audit evidence and engineering order

Zach Karp audited published main on November 10 and reported 333 passing unit tests and 36 responsive routes at five widths. On November 20 Robby supplied the FuelWell Trello export. It contains one release blocker (P0), 26 P1, 16 P2, and two P3 findings, plus the Start Here guide and six empty workflow cards. The November 18 integration below is the starting point. See the private candidate handoff for the November 20 card register, implementation references and acceptance evidence.

| Order | Finding and root cause | Implemented work and regression | Remaining acceptance |
| --- | --- | --- | --- |
| 1 | GitHub confirms the repository is public and the connected account has administrative access. | Reconciled 111 branch heads and 111 PR heads. Private handoff preserves the combined candidate and the historic work index. | Owner decision on making precisely `RBarbieri13/FuelWell` private. Before any change, record collaborator access and deployment integrations. Check provider-side artifacts separately. No evidence here establishes compromise. |
| 2 | Multiple page and storage paths independently selected preview or authenticated data. In-flight responses could outlive the account that started a request. | `src/lib/app-identity.ts` resolves the verified owner ahead of sample selection. The browser invalidates per-account state on transitions. Server write preconditions and client response checks bind the affected operations. Authentication callbacks exchange codes server-side, signup handles email confirmation and recovery reaches the password form. Unit tests and a shared-browser two-tab run exercise these paths with synthetic accounts. | Robby’s staging project with two disposable accounts. Verify fresh login, sign-out across tabs, OAuth/PKCE, reset email delivery, expiration, restart and cross-device persistence. |
| 3 | Coach could use a client snapshot or previously client-writable memory as factual account context. A captured approval could become stale while other screens changed data. | `src/lib/coach/server-snapshot.ts` builds signed-in context using owner-scoped records. Prior untrusted memory is excluded. Current signed proposals bind the owner, verified login session, conversation, tool, arguments and state. A database transaction handles confirmed writes, one-time consumption and audit. DB tests cover concurrent confirmation, stale state and rollback. New deletions and grocery changes keep a private, time-limited undo receipt that can restore exact rows across app workers. Older deletions have no such receipt. | Check actual grants and triggers after migrations in staging; verify a mutation on a second screen invalidates a pending approval. |
| 4 | Provider dispatch and accounting were separate, and simultaneous requests could exceed a shared allowance. | `src/lib/coach/paid-usage.ts` reserves the maximum configured charge before dispatch and settles after receiving usage. Chat rounds, fallback models, photo estimates and live release probes all use it. SQL serializes competing accounts in a shared plan. Client roles cannot fund or rewrite the ledger. Uncertain attempts retain a reservation and correlation ID for reconciliation. | Supply approved rates, model bounds, rolling plan allowances, rate limits and explicit membership in staging. Exercise the simulated paths before authorizing paid staging checks. |
| 5 | The merged lockfile had critical and high advisories. The August release checks had gaps across Linux, SQL and source changes. | Updated both dependency locks, runtime packages and development checks. CI exercises build, lint, type checking, unit tests, smoke, bounded mobile checks and real disposable PostgreSQL migrations. Production dependency audit returned zero. | Full npm audit still reported 17 high development-package entries from GHSA-fc5q-39xc-vjpf on November 18. GitHub withdrew that advisory the same day. Re-run the registry-backed gate before any release and investigate any new IDs. No advisory is suppressed. |
| 6 | The reviewed public manifest returned 503 and the CLI-built web app did not supply a verified source revision. Unknown provenance prevented native release qualification. | `tools/release/build-provenance.mjs` ties the manifest to the clean checkout or verified archive. Vercel retains the schema required by the native release gate. Fly exposes its own image identity. The manifest bypasses the authentication dependency. Static readiness reads never bill. Paid preflight requires an operator POST and meters the designated user. | After a separately approved staging release, compare the immutable URL, provider deployment or image ID and full SHA. Verify an actual TestFlight installation, model reachability, persistence and the candidate’s public privacy/support pages. |

## Supabase handoff

The versioned migrations, checksums and role tests are included for review. Robby owns hosted Supabase. Apply the new migrations in filename order **only to a separately approved target** after comparing its existing schema, policies and rows. The marketing migration preserves existing records and will stop on conflicting normalized emails. The Coach migration treats old memory as untrusted and rebuilds from the owner’s profile. Neither migration provisions a paid customer or chooses prices.

The server needs its service-role credential for administrative Coach operations. Populate the model tariffs and shared plans from the approved commercial terms and enroll only the intended test users. The public client uses its public key. A zero-row schema check establishes that the server can reach a table. Only a two-account exercise on the chosen project establishes deployed account isolation.

## Before expanding alpha

1. Use the card register to review open acceptance requirements. Record the exact candidate, test account mode and observed result before closing a card.
2. Review the private candidate and the repository visibility decision. Agree which staging deployment will carry the immutable revision. A GitHub push to the default branch can trigger release automation.
3. Run staging identity, persistence, pending-action and paid-plan acceptance using known fixtures, approved credentials and a bounded test allowance.
4. Compare the manifest to the actual provider record and the installed iOS build. Record a go/no-go against that exact candidate before inviting additional testers.

## Evidence

- [Audit email](https://mail.google.com/mail/u/?authuser=rbarbieri13%40gmail.com#all/1a1c6fa17c41b5d6)
- [Consultant board](https://trello.com/b/bEU9o5Wx/fuelwell) and [Start Here card](https://trello.com/c/1CV9m2aV/52-start-here-fuelwell-audit-action-plan)
- [GitHub repository](https://github.com/RBarbieri13/FuelWell) and [App Store release branch](https://github.com/RBarbieri13/FuelWell/tree/release/fuelwell-appstore-20260809)
- [TestFlight invitation](https://mail.google.com/mail/u/0/#all/19ff4feae729c983) and [Apple’s testing window](https://developer.apple.com/testflight/)
- [Withdrawn picomatch advisory](https://github.com/advisories/GHSA-fc5q-39xc-vjpf)
