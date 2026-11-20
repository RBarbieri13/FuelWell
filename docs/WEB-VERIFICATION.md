# Web and tooling verification

Use Node 22 and run `npm ci` beside the relevant package-lock.json. The root web app, build dashboard and PDF generator have independent locks. Root CI and the Fly Dockerfile build the same npm resolution with Node 22. The production image runs Next's standalone output. The source archive digest and commit bind the lockfile to the source reviewed in CI.

## Browser commands

Run `npx playwright install chromium webkit` after installing root dependencies. Preview and mock start a loopback dev server. Set `FUELWELL_PLAYWRIGHT_BASE_URL` to test an already-running local review instance. To exercise an optimized build, run `npm run build`, then set `FUELWELL_PLAYWRIGHT_SERVER_COMMAND='npm run start:test'`. Each test has a fresh browser context. `-- --list` after an npm suite command lists its cases before running.

| Command | Inputs | Scope and side effects |
| --- | --- | --- |
| `npm test` or `npm run test:preview` | Sample-mode app, no account or provider key | Public routes, sample dashboard and day log, Daily Review, interface states and keyboard controls. Sample writes stay in a disposable browser. `test:smoke` runs its shorter smoke subset. |
| `npm run test:mock` | Sample-mode app | Coach streaming, retries, rich responses and budget UI use synthetic fixtures. |
| `npm run test:mobile:bounded` | Built local app and both Playwright engines | Chromium and mobile WebKit check compact route layout. |
| `npm run test:staging` | Dedicated staging URL, email and password | Real login and session probe, profile, meals, activity and groceries. Runs serially because fixture writes and cleanup share an account. Some journeys reset onboarding or replace grocery lists. Coach turns are mocked. |
| `npm run test:live` | Funded, dedicated staging member and server-side provider, metering and rates | Authenticated requests spend provider credit, archive the current chat, write Coach history and can change account records. Use an approved budget and disposable account. The read-only health endpoint uses the runtime's gateway, OIDC and direct credential selection. Actual responses verify inference. |
| `tools/release/test-ios-candidate-ui.sh` | Verified immutable deployment, two dedicated accounts, funded provider, Mac and release inputs | Runs two-account isolation, live preflight, live Coach, fresh sign-in persistence, Chromium/WebKit and native simulator checks. Follow the existing candidate runbook for the complete release gate. |

For staging and live, set `FUELWELL_PLAYWRIGHT_BASE_URL`, `FUELWELL_UI_TEST_EMAIL` and `FUELWELL_UI_TEST_PASSWORD` outside the repository. The requested suite determines which specs run, independently of credentials in the parent shell. Playwright's list reporter counts passed, failed, skipped and interrupted tests. A missing prerequisite produces an explicit **BLOCKED** message and a nonzero exit, with that reason in the GitHub step summary. Blocked suites provide no passing case evidence.

The optional phone-journey live benchmark sends multiple prompts and writes fixture meals, workouts and groceries. Its funded invocation is `FUELWELL_RUN_LIVE_COACH_BENCHMARK=1 npm run test:live -- tests/mobile-persistence-journeys.spec.ts`. The default live selection excludes those benchmark turns.

## Pull requests and staging

Root Web CI runs lint, types, build, unit, database, dependency and credential-free browser checks for every pull request. The `web-build` status includes the preview, mock and mobile browser checks. The repository owner configures the required checks on the protected branch, including `web-typecheck` and `web-build`. GitHub's **Web staging verification** workflow is manual. Configure the staging environment's reviewers, trusted branch rules, synthetic account secrets and `FUELWELL_STAGING_BASE_URL` environment variable before dispatch. Funding live inference and installing a signed candidate are separate release actions.

## Independent tools

| Directory | Maintainer role | Local gates |
| --- | --- | --- |
| Root | Web product and release maintainers | `npm ci`, `npm audit --omit=dev`, `npm audit`, lint, typecheck, unit, build and browser suites. The bundled shadcn stylesheet and checked-in components build without a runtime CLI. |
| `tools/build-dashboard` | Build dashboard maintainer | `npm ci`, `npm audit --audit-level=high`, `npm run build`. Configure its own project root, access and repository credentials independently. |
| `tools/pdf` | Offline document generation maintainer | `npm ci`, `npm audit --audit-level=high`, `npx playwright install chromium`, then `node build-doc-pdf.js input.md /absolute/path/output.pdf QA Fixture Smoke` using trusted fixture Markdown. The generated PDF contains a locally rendered Mermaid diagram in CI. |

The Tool dependency checks workflow verifies each utility on relevant pull requests. Review shadcn additions in a development checkout, including the generator's exact version and resulting source diff. See [dependency dispositions](DEPENDENCY-REVIEW.md).
