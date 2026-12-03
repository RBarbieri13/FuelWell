# FuelWell development plan: Zach's 45 Trello cards

Written 2026-12-03 by Claude Code. Starts from `docs/HANDOFF-CLAUDE-CODE.md`. Nothing in this plan is approved until Robert says go.

## Mission

Close every one of Zach Karp's 306 checklist items on 45 cards, with evidence, until the full local gate is green, without deploying, merging to main, spending provider money or touching live accounts.

**Done means** `docs/trello-acceptance/ledger.json` holds 306 of 306 items, each in exactly one state:

| State | Meaning |
|---|---|
| verified | A named test, command or file line proves it, at a recorded commit. |
| fixed | It was missing or wrong, was changed in this run, and has a test that proves it. |
| owner-blocked | It cannot be proven locally. The entry names the one thing that unblocks it. |

"Implemented in source" is not a state. The November pass left 34 of 45 cards with no card-specific acceptance.

**Gate that must pass before the run is called done**

| Check | Command | Pass |
|---|---|---|
| Lint | `npm run lint` | exit 0 |
| Types | `npm run typecheck` | exit 0 |
| Unit | `npm run test:unit` | all pass, count not below 586 |
| Build | `npm run build` | exit 0 |
| Preview browser | `npm run test:preview` on the built app | 37 of 37 |
| Mock Coach | `npm run test:mock` | 5 of 5 |
| Mobile | `npm run test:mobile:bounded` | 38 of 38 |
| Database | every file in `tests/database/` on a throwaway local Postgres 17, the version CI uses | all pass |
| Dependencies | `npm audit --omit=dev` | zero high or critical |
| iOS shell | `xcodebuild` Debug simulator build, signing off | BUILD SUCCEEDED |
| Ledger | count of entries in the three states | 306 |

**Out of scope without a separate yes:** push, pull request, merge, deploy, TestFlight upload, repo visibility change, restoring or migrating the hosted database, staging or live suites, refreshing visual baselines, deleting or cleaning any older checkout, messaging Zach or Max.

## Where things stand today (checked 2026-12-03)

| Item | Result |
|---|---|
| Checkout | `/Users/robert.barbieri/Developer/FuelWell-Claude-Handoff-20261203` at `6c39b511` on top of product commit `5c2ef45d`. Two local additions today: the working branch and this untracked plan file. |
| Working branch | `dev/trello-acceptance-20261203`, local only, same commit |
| `npm ci`, lint, types, build | all exit 0 |
| Unit tests | 586 of 586 |
| Preview browser | 29 passed, 8 failed. The handoff recorded 30 and 7. The failing set shifted, so some of it is flaky. |
| Mock Coach | 5 of 5 |
| Mobile suite and iOS build | not re-run today. Handoff figures are 38 of 38 and BUILD SUCCEEDED. |
| Local tools | Node 22.20.0, Postgres 14.20, Xcode 26.3, Playwright browsers present. No Docker, no Supabase CLI, no secret scanner. CI runs the database fixtures on Postgres 17. |
| Trello source | Board export of Nov 14 to Nov 20. 52 cards: 45 audit cards with 306 items, 6 empty column-header cards, 1 Start here guide with 6 reading steps. |
| Live Trello board | The connector cannot read it. Anything Zach changed after Nov 20 is unknown. |
| Zach email | Last message Nov 21. Audit call accepted for Tue Nov 24, 4 to 5 pm. No notes from that call are on record. |
| GitHub | Repo still public, `gh` token invalid, SSH read works. All three checked today. |
| Hosted | Release manifest returns 503 on the Vercel alias and fuelwellhealth.com, checked today. From Codex's SERVICES.md and not re-checked by me: 503 on the other two hosts, Supabase project inactive, TestFlight build 202608120749 expired Nov 10. |

Today's eight preview failures: `tests/daily-review-ledger.spec.ts:44` at 320, 375, 390 and 430 px, `tests/smoke.spec.ts` lines 10, 146 and 185, and `tests/theme-ownership.spec.ts:4`.

## How the run works

**Verify and fix are separate jobs.** A verifier gets the card's checklist and the code. It does not get Codex's claim that the card is done. A fixer only works from a verifier's gap list. A reviewer checks the fixer.

**Eight lanes, split by who may write which files.** Two agents never write the same file. Cards are grouped by lane for verifying. Fixes follow the file: a gap goes to the lane that owns the file, even when the card sits in another lane. Lane 5 is the only writer of `supabase/migrations/`.

| Lane | Area | Files it alone may write | Cards | Checklist items |
|---|---|---|---|---|
| 1 | Browser gate and tests | tests/*.spec.ts, tests/helpers/**, playwright config, src/components/daily-detail/** | TST-02, DES-01, DEV-01, TST-03 | 25 |
| 2 | Sign-in and identity | src/app/(auth)/**, src/components/auth/**, src/lib/app-identity.ts, src/lib/preview-session.ts | AUTH-01, AUTH-02, DAT-09, SEC-10 | 25 |
| 3 | Coach core | src/app/api/coach/**, src/lib/coach/** except paid-usage and photo files | DAT-02, DAT-03, SEC-05, SEC-07, SEC-09, DAT-06, DAT-08, OPS-03 | 48 |
| 4 | Metering and paid inference | src/lib/coach/paid-usage.ts, photo estimate files, launch-preflight, release-observations | SEC-02, SEC-03, SEC-04, SEC-06, REL-03 | 38 |
| 5 | Data and database | supabase/migrations/** (sole owner), tests/database/**, src/lib/use-meal-plan.ts, calendar-day files, src/lib/log-transaction.ts, src/lib/goal-target-policy.ts | DAT-01, DAT-04, DAT-05, DAT-07, PRV-01, SEC-08, LEG-01, LEG-02 | 58 |
| 6 | Marketing and Founders | src/app/(marketing)/**, src/app/api/signup/**, src/lib/email.ts | MKT-01, MKT-02, MKT-03 | 18 |
| 7 | Release, iOS and CI | .github/workflows/**, ios/**, tools/**, package files, docs/RELEASE-RUNBOOK.md | REL-01, REL-02, REL-04, IOS-01, IOS-02, OPS-01, OPS-02, TST-01, SEC-01 | 61 |
| 8 | Product surfaces and docs | src/app/app/activity/**, photo review, barcode adapter, recipes data, docs/** except the runbook | PRD-01, PRD-02, DOC-01, GOV-01 | 33 |

Shared files have one owner each:

| File or group | Owner |
|---|---|
| `tests/unit/**` | The lane whose code the test covers. New unit tests get a new file per card. |
| `src/app/api/coach/**` and `src/lib/coach/client-store.ts` | Lane 3. This covers the Coach parts of DAT-09 and SEC-06. |
| `src/lib/log-transaction.ts` | Lane 5. This covers the save path of DAT-03. |
| `docs/RELEASE-RUNBOOK.md` | Lane 7 |
| Every other file under `docs/` | Lane 8. Other lanes send it the wording. |
| `package.json` and lockfiles | Lane 7 |

Each lane works in its own git worktree under `/Users/robert.barbieri/Developer/fw-lanes/` on its own branch and its own port range, from step 2 onward. Browser suites and builds run one at a time per checkout.

**Every agent brief carries these rules**

- Read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code. This is Next 16.
- No deploy, merge, push, staging suite, live suite or visual baseline refresh.
- No paid provider calls. Coach and photo inference stay on fixtures.
- Never copy card email addresses out of the raw Trello export.
- Stage files by name. Never `git add -A`.
- Report in the form: did X, Y verified, Z not verified because of a named reason.

**Models.** Subagents run on Sonnet 5.5 under Robert's global cost rule. The orchestrating session reviews every security lane result itself.

## Steps

| # | Step | Verify | Risk |
|---|---|---|---|
| 0 | Setup. Working branch, dependencies, baseline. Done today. | Table above | none |
| 1 | Green gate. One agent fixes the eight preview failures in lane 1 files, by fixing selectors or the component, never by refreshing baselines. | Preview 37 of 37 three runs in a row, mock 5 of 5, mobile 38 of 38 | low |
| 2 | Verify sweep. Eight verifiers, one per lane, each in its own worktree, change no product code. They check all 306 items and write one evidence file per card under `docs/trello-acceptance/`. Lane 5 runs the database fixtures on a throwaway local Postgres 17. | Ledger has 306 entries. Every "verified" entry names a test or file line that I spot-check. | **[RISKY]** creates worktrees outside the checkout. Needs `brew install postgresql@17`, a new package beside the existing Postgres 14. Without it the database gate is owner-blocked. |
| 3 | Gap list review. I read the gaps, drop false ones, and order the fixes by priority P0 to P3. | Gap list file with one row per gap | none |
| 4 | Fix waves. One fixer per lane with gaps, in its own worktree. Each fix lands with a test. | Lane gate green in its worktree | **[RISKY]** New migration files are written but never applied to a hosted database. Dependency upgrades change `package-lock.json`. |
| 5 | Review. A second agent per lane reviews the diff. Lanes 2, 3 and 4 get a security review for account isolation, server-side confirmation and metering. | Zero open high findings | none |
| 6 | Integrate. Merge lane branches into the working branch one at a time, lowest lane first. | Full gate table green on the merged branch | **[RISKY]** local merges. Undo by resetting the working branch to `6c39b511`. |
| 7 | Credential history scan for GOV-01. Scan all refs locally with gitleaks. | Scan report file. Any hit is reported to Robert, not rotated by me. | **[RISKY]** needs `brew install gitleaks`. No scanner is installed today. |
| 8 | Final ledger and a per-card status page for Zach. Draft only. | 306 of 306 in the three states | none |
| 9 | Owner-gated work, one yes each, listed below. | per item | **[RISKY]** each one changes something outside this Mac |

## Owner-gated items

| Item | Cards it unblocks | What Robert decides or does |
|---|---|---|
| GitHub sign-in | pull requests, TST-01 | Run `gh auth login -h github.com` |
| Make the repo private | GOV-01, OPS-01 | Decide. It can break the Vercel, Fly and build dashboard links, so it goes after step 7. |
| Push the branch and open a pull request | TST-01 | Say yes after step 6 |
| Required checks on the protected branch | TST-01 | Repo admin setting |
| Staging database and two test accounts | the 18 "Staging check" cards, DAT-04 | Restore the inactive Supabase project or name a new staging one |
| Provider spending ceiling and funded gateway | the 8 "Provider check" cards | Name a dollar ceiling |
| Approved immutable deployment | REL-01, REL-02 | Approve a deploy of a named commit |
| New TestFlight build on a real iPhone | REL-04, IOS-02, DAT-07 | Approve an upload |
| Web-first or native iOS | IOS-01 | Decide |
| Health target limits | SEC-08 | Approve the limits |
| Food data rights | PRD-01 | Approve the data sources |
| Founders terms and welcome dates | LEG-02, MKT-03 | Approve the wording |
| Privacy and retention rules | PRV-01 | Approve the retention periods |
| What the Nov 24 call changed | all | Tell me, or get Zach to fix board access |

## All 45 cards

State counts from the November 20 pass: Hosted failure 1, Approval needed 8, Verified locally 6, Staging check 18, Device check 4, Provider check 8.

| # | Card | Pri | Title | Lane | Items | Nov 20 state | Final acceptance needs |
|---|---|---|---|---|---|---|---|
| 1 | [REL-01](https://trello.com/c/K6fDmfEK) | P0 | Restore verified immutable iOS release manifests | 7 | 8 | Hosted failure | An approved immutable deployment |
| 2 | [GOV-01](https://trello.com/c/cpj3MPyu) | P1 | Make the product repository private and verify integration access | 8 | 9 | Approval needed | Your decision |
| 3 | [SEC-01](https://trello.com/c/Pe429xHN) | P1 | Triage and upgrade vulnerable production dependencies | 7 | 8 | Verified locally | Nothing. Can close locally. |
| 4 | [TST-01](https://trello.com/c/3fvOOnVs) | P1 | Add required web pull-request quality checks | 7 | 7 | Approval needed | Your decision |
| 5 | [AUTH-01](https://trello.com/c/9K1EFx1r) | P1 | Validate safe internal return paths after password and OAuth sign-in | 2 | 7 | Staging check | Staging database and two test accounts |
| 6 | [AUTH-02](https://trello.com/c/Fg9CeAen) | P1 | Complete password recovery with a new-password form | 2 | 6 | Staging check | Staging database and two test accounts |
| 7 | [DAT-01](https://trello.com/c/CZYtCcwl) | P1 | Scope and restore goals integrations and meal plans per user | 5 | 8 | Staging check | Staging database and two test accounts |
| 8 | [DAT-02](https://trello.com/c/ddolD8ba) | P1 | Build signed-in Coach context from authoritative server data | 3 | 7 | Staging check | Staging database and two test accounts |
| 9 | [DAT-03](https://trello.com/c/92s2bQtZ) | P1 | Make multi-step saves atomic and acknowledge committed results | 3 | 7 | Staging check | Staging database and two test accounts |
| 10 | [DAT-04](https://trello.com/c/ITB1dCGt) | P1 | Reconcile native and web migration trees against staging | 5 | 8 | Staging check | Staging database and two test accounts |
| 11 | [DAT-07](https://trello.com/c/b2czdiD9) | P1 | Fix local calendar dates and open-tab day rollover | 5 | 5 | Device check | Signed build on a real iPhone |
| 12 | [DAT-09](https://trello.com/c/Z9o7knIr) | P1 | Unify preview and authenticated identity across pages and APIs | 2 | 5 | Staging check | Staging database and two test accounts |
| 13 | [PRV-01](https://trello.com/c/nIgEWbfF) | P1 | Implement supported export deletion and retention workflows | 5 | 8 | Staging check | Staging database and two test accounts |
| 14 | [SEC-04](https://trello.com/c/uLH62V4C) | P1 | Make the Coach usage ledger server controlled | 4 | 9 | Staging check | Staging database and two test accounts |
| 15 | [SEC-05](https://trello.com/c/8hy4EGAK) | P1 | Make Coach audit records append only and tamper resistant | 3 | 6 | Staging check | Staging database and two test accounts |
| 16 | [SEC-07](https://trello.com/c/seygH1Qo) | P1 | Enforce server-bound confirmation for destructive Coach actions | 3 | 6 | Staging check | Staging database and two test accounts |
| 17 | [SEC-09](https://trello.com/c/rBU6ybVB) | P1 | Isolate Coach chat caches across browser accounts | 3 | 5 | Staging check | Staging database and two test accounts |
| 18 | [REL-03](https://trello.com/c/4FBU2X6W) | P1 | Separate configured readiness from verified live provider health | 4 | 8 | Provider check | Funded provider and a spending ceiling |
| 19 | [SEC-02](https://trello.com/c/xhePbbc4) | P1 | Protect the paid live-preflight inference probe | 4 | 7 | Provider check | Funded provider and a spending ceiling |
| 20 | [SEC-03](https://trello.com/c/3KSYPGjN) | P1 | Require account authorization and metering for photo inference | 4 | 7 | Provider check | Funded provider and a spending ceiling |
| 21 | [SEC-06](https://trello.com/c/QppkF7qq) | P1 | Fail closed on metering errors and reserve concurrent spend | 4 | 7 | Provider check | Funded provider and a spending ceiling |
| 22 | [REL-02](https://trello.com/c/AIrk4ZPo) | P1 | Pin native release checkout to the approved candidate commit | 7 | 5 | Device check | Signed build on a real iPhone |
| 23 | [REL-04](https://trello.com/c/J6tjHdo1) | P1 | Establish the newest installable TestFlight build and source provenance | 7 | 6 | Device check | Signed build on a real iPhone |
| 24 | [LEG-01](https://trello.com/c/NpDjRHfH) | P1 | Verify and secure legacy marketing-account email linkage | 5 | 7 | Staging check | Staging database and two test accounts |
| 25 | [LEG-02](https://trello.com/c/G6Z3rxbE) | P1 | Separate Founding 100 reservation from entitlement activation | 5 | 7 | Approval needed | Your decision |
| 26 | [MKT-02](https://trello.com/c/2EUKUroF) | P1 | Deduplicate and rate-limit founder welcome emails | 6 | 7 | Provider check | Funded provider and a spending ceiling |
| 27 | [SEC-08](https://trello.com/c/xHhDEGYc) | P1 | Unify goal limits and confirm high-impact target changes | 5 | 8 | Approval needed | Your decision |
| 28 | [OPS-01](https://trello.com/c/Na7dvC5a) | P2 | Support private GitHub source access in the build dashboard | 7 | 6 | Approval needed | Your decision |
| 29 | [OPS-02](https://trello.com/c/eKCZfW8T) | P2 | Align tested and shipped dependency resolution and tool ownership | 7 | 8 | Provider check | Funded provider and a spending ceiling |
| 30 | [DAT-05](https://trello.com/c/jvPgTVGk) | P2 | Enforce parent ownership in child database relationships | 5 | 7 | Staging check | Staging database and two test accounts |
| 31 | [DAT-06](https://trello.com/c/VCxUp1nX) | P2 | Preserve grocery source and category metadata through Coach changes | 3 | 6 | Staging check | Staging database and two test accounts |
| 32 | [DAT-08](https://trello.com/c/tVBXBZ5X) | P2 | Persist expiring undo actions and workout sessions across workers | 3 | 5 | Staging check | Staging database and two test accounts |
| 33 | [OPS-03](https://trello.com/c/yn2rnRK3) | P2 | Make essential persistence failures visible and retryable | 3 | 6 | Staging check | Staging database and two test accounts |
| 34 | [PRD-02](https://trello.com/c/Pcux62vP) | P2 | Remove sample activity from authenticated user timelines | 8 | 7 | Staging check | Staging database and two test accounts |
| 35 | [SEC-10](https://trello.com/c/f0rfSWKd) | P2 | Restrict preview host matching to exact approved hosts | 2 | 7 | Verified locally | Nothing. Can close locally. |
| 36 | [TST-02](https://trello.com/c/jtffrPmu) | P2 | Repair stale Coach and workout browser-test selectors | 1 | 5 | Verified locally | Nothing. Can close locally. |
| 37 | [TST-03](https://trello.com/c/S18PWHWa) | P2 | Separate preview staging live-provider and candidate test suites | 1 | 8 | Provider check | Funded provider and a spending ceiling |
| 38 | [DOC-01](https://trello.com/c/sjPhclDU) | P2 | Publish current setup environment and release documentation | 8 | 9 | Provider check | Funded provider and a spending ceiling |
| 39 | [IOS-01](https://trello.com/c/R5YZcjG9) | P2 | Decide and document the web-first versus native iOS roadmap | 7 | 6 | Approval needed | Your decision |
| 40 | [IOS-02](https://trello.com/c/cxmqWLld) | P2 | Keep external navigation outside the release-bound WKWebView | 7 | 7 | Device check | Signed build on a real iPhone |
| 41 | [MKT-01](https://trello.com/c/1rUW1uQ7) | P2 | Validate marketing signup payloads and handle malformed JSON safely | 6 | 6 | Verified locally | Nothing. Can close locally. |
| 42 | [MKT-03](https://trello.com/c/jrjwy58z) | P2 | Replace stale founder welcome dates and approve recipient settings | 6 | 5 | Approval needed | Your decision |
| 43 | [PRD-01](https://trello.com/c/Ik9KjOJx) | P2 | Define production barcode photo and nutrition data provenance | 8 | 8 | Approval needed | Your decision |
| 44 | [DES-01](https://trello.com/c/zGlurWPn) | P3 | Document scoped theme ownership and component-state baselines | 1 | 6 | Verified locally | Nothing. Can close locally. |
| 45 | [DEV-01](https://trello.com/c/QWquwivh) | P3 | Extract cohesive feature modules after regression coverage exists | 1 | 6 | Verified locally | Nothing. Can close locally. |

## Assumptions

- The Nov 20 board export is the scope. Cards or checklist edits made after it are not included.
- The six empty column-header cards and the Start here guide need no code.
- Alpha goal is Zach's wording: no cross-account data, and AI usage counted per client but shared per plan.
- Work stays on `dev/trello-acceptance-20261203`. `stabilization/trello-20261120` and `main` do not move.
