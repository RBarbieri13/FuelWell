# Lane 1 checklist: Browser gate and tests

Checklist text is verbatim from the 2026-11-20 board export. It carries no claim about whether an item is done.

## TST-02 | Repair stale Coach and workout browser-test selectors (P2)

Where to start looking (pointers only, not evidence): none listed

- `TST-02.01` [implementation] Scope meal assertions to the actual meal list/cards and workout assertions to the intended result region or uniquely named action.
- `TST-02.02` [implementation] Retain containment, touch target, focus, and behavior assertions.
- `TST-02.03` [implementation] Re-run these exact failures before broadening test runs.
- `TST-02.04` [acceptance] Both original scenarios pass with precise selectors, and intentional meal-grid or workout-filter regressions still fail. No source UI change is required merely to satisfy the stale selectors.
- `TST-02.05` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DES-01 | Document scoped theme ownership and component-state baselines (P3)

Where to start looking (pointers only, not evidence): `docs/THEME-OWNERSHIP.md`, `tests/theme-ownership.spec.ts`

- `DES-01.01` [implementation] Document canonical tokens by surface, remove genuinely unused/contradictory definitions, and add component-state examples and visual baselines for reachable product components.
- `DES-01.02` [implementation] Defer broad restyling until the release/privacy/data issues are addressed.
- `DES-01.03` [acceptance] Each token layer has an owner and intended routes
- `DES-01.04` [acceptance] marketing changes do not alter /app or /preview
- `DES-01.05` [acceptance] focused visual regressions cover desktop and compact mobile.
- `DES-01.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DEV-01 | Extract cohesive feature modules after regression coverage exists (P3)

Where to start looking (pointers only, not evidence): `src/components/daily-detail/daily-review-section.tsx`, `src/components/daily-detail/detail-surfaces.tsx`, `tests/daily-review-ledger.spec.ts`

- `DEV-01.01` [implementation] After behavior is covered, extract cohesive feature hooks, validation/domain services, and small view sections along actual change boundaries.
- `DEV-01.02` [implementation] Keep data generators separate.
- `DEV-01.03` [implementation] Start with the module touched by a funded remediation rather than launching a repository-wide refactor.
- `DEV-01.04` [acceptance] The selected feature can be changed with focused tests and a small reviewable diff
- `DEV-01.05` [acceptance] behavior and accessibility remain stable. This is optional maintainability work, not an immediate release blocker.
- `DEV-01.06` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## TST-03 | Separate preview staging live-provider and candidate test suites (P2)

Where to start looking (pointers only, not evidence): `docs/WEB-VERIFICATION.md`, `tests/helpers/suite-setup.ts`, `tests/helpers/suites.ts`, `tests/unit/browser-suite-selection.test.ts`

- `TST-03.01` [implementation] Separate preview, deterministic/mock, authenticated staging, live-provider, and candidate/native projects.
- `TST-03.02` [implementation] Resolve provider test capability consistently with runtime configuration.
- `TST-03.03` [implementation] Provide safe setup and explicit blocked outcomes without weakening the release-account requirement.
- `TST-03.04` [acceptance] Each suite documents its inputs and side effects
- `TST-03.05` [acceptance] preview runs are credential free
- `TST-03.06` [acceptance] real persistence tests still demand real dedicated accounts
- `TST-03.07` [acceptance] summary distinguishes passed, failed, skipped, and blocked.
- `TST-03.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
