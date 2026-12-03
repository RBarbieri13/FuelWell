# FuelWell

FuelWell’s web app handles nutrition, meals, workouts, groceries, progress and Coach. The iOS application opens the same interface after checking the release manifest on its bound deployment. The package version is 1.4.0. Each TestFlight binary also has a build number and an immutable source and deployment binding.

## Run locally

Use Node 22 and npm from the repository root. Run these checks from a full checkout. Unit tests use fixtures.

```sh
npm ci
npm run lint
npm run typecheck
npm run test:unit
npm run build
```

To explore sample data, start the development server and open localhost:3000/preview. For local browser tests, install the Playwright browsers first.

```sh
npm run dev
# In a second terminal
npx playwright install chromium webkit
npm run test:preview
```

Copy `.env.local.example` to `.env.local` to use a dedicated development backend. Supply only the variables for the path being tested. Next.js fetches the app fonts during a clean web build, and npm and Playwright downloads require network access or a populated cache.

## Current documentation

| Task | Maintained guide |
| --- | --- |
| Configure the app, providers and release jobs | [Environment reference](docs/ENVIRONMENT.md) and [sanitized example](.env.local.example) |
| Choose a test suite and interpret its result | [Web verification](docs/WEB-VERIFICATION.md) |
| Identify the shipping iOS product, verify a candidate or check rollback | [Release runbook and dated status](docs/RELEASE-RUNBOOK.md) |
| Review database changes before a staging apply | [Migration manifest](docs/SUPABASE-MIGRATION-MANIFEST.md) and [migration runner](tools/supabase/apply-migrations.sh) |
| Run the separately deployed private build dashboard | [Dashboard setup](tools/build-dashboard/README.md) |

Dated audits, iOS handoffs and design reports preserve the evidence available when written. The March memory, historical app map, August candidate report and November 18 [integration review](docs/ALPHA-STABILIZATION.md) describe earlier snapshots. Use the current guides above for setup, migration and release decisions.

The June 2026 handoffs, plans and runbooks, `DESIGN_PASS_REPORT.md`, the `SURF_REPORT_*.md` files, the Alpha stabilization review and the April 2026 video planning documents open with a historical banner. Their setup, migration and deploy steps are not current.
