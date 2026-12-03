# Lane 8 checklist: Product surfaces and docs

Checklist text is verbatim from the 2026-11-20 board export. It carries no claim about whether an item is done.

## PRD-01 | Define production barcode photo and nutrition data provenance (P2)

Where to start looking (pointers only, not evidence): `src/components/log/photo-estimate-review.tsx`, `src/lib/food/barcode-adapter.ts`, `src/lib/recipes-data.ts`, `tests/smoke.spec.ts`, `tests/unit/seed-data-verifier.test.ts`

- `PRD-01.01` [implementation] Label the seed adapter honestly, choose a real barcode data provider if required, preserve nutrition sources, and keep explicit photo review before save.
- `PRD-01.02` [implementation] Validate curated datasets and generated variants for duplicates, allergens, units, and plausibility.
- `PRD-01.03` [implementation] Treat provider acquisition/licensing as a separate product dependency.
- `PRD-01.04` [acceptance] Representative real product codes work through the chosen provider
- `PRD-01.05` [acceptance] unknowns stay unknown
- `PRD-01.06` [acceptance] no image estimate is auto-saved or presented as verified measurement
- `PRD-01.07` [acceptance] source and portion uncertainty remain visible.
- `PRD-01.08` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## PRD-02 | Remove sample activity from authenticated user timelines (P2)

Where to start looking (pointers only, not evidence): `src/app/app/activity/page.tsx`, `tests/unit/activity-timeline.test.ts`

- `PRD-02.01` [implementation] Limit the sample timeline to explicit preview sessions.
- `PRD-02.02` [implementation] For real accounts, derive timeline items from actual persisted events or render a helpful empty state.
- `PRD-02.03` [implementation] Preserve source labels for actual estimates and disconnected signals.
- `PRD-02.04` [acceptance] An empty authenticated account shows no sample activity
- `PRD-02.05` [acceptance] a populated account shows only its own events
- `PRD-02.06` [acceptance] preview still demonstrates the intended flow clearly.
- `PRD-02.07` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## DOC-01 | Publish current setup environment and release documentation (P2)

Where to start looking (pointers only, not evidence): `docs/ENVIRONMENT.md`, `docs/RELEASE-RUNBOOK.md`, `tests/unit/maintained-doc-links.test.ts`

- `DOC-01.01` [implementation] Create a current README, sanitized environment templates, topology/release runbook, and a dated verified-status register.
- `DOC-01.02` [implementation] Label historical reports as historical without rewriting their evidence.
- `DOC-01.03` [implementation] Add a document index and machine-checked links.
- `DOC-01.04` [implementation] Do not paste secrets into examples or these reports.
- `DOC-01.05` [acceptance] A new developer can run the credential-free suite from the README
- `DOC-01.06` [acceptance] every environment variable has owner/scope/default guidance
- `DOC-01.07` [acceptance] release claims link to current evidence
- `DOC-01.08` [acceptance] obsolete documents cannot be mistaken for migration instructions.
- `DOC-01.09` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.

## GOV-01 | Make the product repository private and verify integration access (P1)

Where to start looking (pointers only, not evidence): none listed

- `GOV-01.01` [implementation] Have the owner change visibility to private after checking authorized collaborators and deployment integrations.
- `GOV-01.02` [implementation] Keep this audit and any security detail out of public commits or issues.
- `GOV-01.03` [implementation] Review reachable history, artifacts, and logs with secret-scanning tools; rotate any credentials actually found to have been exposed.
- `GOV-01.04` [implementation] See the separate repository risk memo.
- `GOV-01.05` [acceptance] Unauthenticated repository access is denied
- `GOV-01.06` [acceptance] invited collaborators and required deployment integrations retain access
- `GOV-01.07` [acceptance] no application secrets are moved to client code
- `GOV-01.08` [acceptance] evidence of the owner action is recorded.
- `GOV-01.09` [acceptance] Record the exact commit, account mode, test commands/results, and any skipped or blocked checks.
