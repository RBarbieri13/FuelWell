# Candidate verification, November 18, 2026

**Version** 1.4.0. **Candidate** `a810b4f441ab7cc5ce4f840a6d65ca99cc3baa0f`. **Branch** `stabilization/consultant-integration-20261118`.

## Verified on the combined source

| Check | Result and boundary |
| --- | --- |
| Ancestry and recovery | Published main and release tips are ancestors. Both have zero commits missing from this candidate. The Git bundle was imported into a second repository initially bootstrapped from published main. The independent historical bundle restored all 222 source refs. |
| Clean dependency installation | npm ci completed with the reviewed lockfile. Frozen Bun install also succeeded during lockfile verification. npm runtime audit found zero affected entries across all severities. Full audit returned 17 high development-package entries through one picomatch advisory, since withdrawn by GitHub. The CI security check still uses the full npm result. |
| Build and tests | Next.js 16.4.6 optimized production build, standalone TypeScript and ESLint passed. Vitest passed 529 tests in 68 files. The build used Node 24 with no hosted credentials. CI is configured for Node 22. |
| SQL | All 21 canonical migrations applied in order to disposable PostgreSQL 17.11. Tests used synthetic records for authenticated and anonymous reads, marketing capture and historical native linkage, shared usage limits, single-use confirmation, two-session contention, rollback and exact undo. No hosted project was changed. |
| Account behavior | On loopback with a simulated auth provider, A’s synthetic Coach history appeared in two tabs. Signing out in one tab cleared both. B signed in to empty history. A failed history reload did not reveal A’s marker. The browser flow also covered pending signup confirmation and password recovery at 390 and 1440 pixels. |
| Release identity | With no Supabase credentials, the built artifact returned **200** for a Fly fixture (schema 2) and a Vercel fixture (schema 1). Both contained the full candidate SHA. A runtime SHA mismatch returned **503**. All three responses used `Cache-Control: no-store`. These were server runs with synthetic provider metadata. |
| Current public endpoints | On November 18 both the documented Vercel alias and the Fly app returned **503** for `/.well-known/fuelwell-release`. Those endpoints still serve earlier deployments. |
| Browser and layout | 32 Chromium checks and 19 mobile WebKit checks passed on this exact artifact. The bounded suite traversed 28 primary routes at 320, 375, 390 and 430 pixels in each engine, including the corrected signup view. An additional 21 Chromium checks covered the public Founders variants, offer prices, fallback count, shared navigation and footer. Marketing data was mocked. |
| Source exposure | A redacted offline scan covered 650 historical commits, 4,890 file versions and 412 PDF pages. An additional scan covered 195 file versions unique to the integration. It identified one public Supabase anonymous JWT. No apparent privileged key matched the reviewed rules. The review did not test any credential with a provider, OCR image pixels or recover expired external artifacts. See credential-and-release-review.md. |

The first concurrent verification runs exhausted the sandbox’s memory. The reported build, lint and type results above are from the successful reruns on the same revision. Chromium used the locally installed Debian headless engine. The tests with a WebKit engine simulate an iPhone viewport. The misconfigured early preview run and the 320-pixel signup overflow were corrected before final browser verification. No Xcode signing, installed-device TestFlight session, paid model call or hosted two-account test took place.

## What remains open

- **Consultant checklists.** Trello was connected as @robertbarbieri2, but the board and Start Here card denied access. Zach's original invitation is [in Gmail](https://mail.google.com/mail/u/?authuser=rbarbieri13%40gmail.com#all/1a1c6fa6c6891947). No cards were read or marked complete.
- **Staging.** Robby owns the hosted Supabase work. Review the compatibility notes, migrations and checksums, provision two synthetic accounts, and define model rates, limits and memberships. No example plan price is provisioned in the application.
- **Release.** Match a separately approved deployment to the candidate's full SHA and the provider's immutable identifier; then verify a build an actual tester can install. Apple’s last verified invitation was for 1.4.0 (202608120749). The branch name and package version do not establish current TestFlight availability.
- **GitHub and credentials.** The repository remains public. The handoff is separate from the public default branch. Any visibility, access, production deployment or credential change remains a separate owner decision.
- **Meeting.** Robby’s Nov 17 email asked Zach and Max about Thursday, November 19, after 2 p.m. Central. No confirmation was found as of this review. [Email thread](https://mail.google.com/mail/u/0/#all/1a1ebdce7ce448d5)

## Provider sources

[Public Vercel manifest](https://fuelwell-preview.vercel.app/.well-known/fuelwell-release) · [Public Fly manifest](https://fuelwell-website.fly.dev/.well-known/fuelwell-release) · [GitHub advisory](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) · [Last confirmed TestFlight invitation](https://mail.google.com/mail/u/0/#all/19ff4feae729c983)
