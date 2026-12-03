# Verification and release evidence · November 20, 2026

Application version **1.4.0**. Candidate `5c2ef45d101ad709450de6080d32479d3a9e0877`. Tree `49bb13c635cc63e49fbd3f8f576e48539a93ffdd`. Development branch `stabilization/trello-20261120`. This archive records a local release candidate. A signed installation and a hosted deployment are separate releases.

| Check | Result |
| --- | --- |
| Source history | Git import into an independent clone of public main matched the candidate commit and tree. Both main edb3707 and the iOS release e5ffaea are ancestors. The integration preserves 54 release-only and four main-only commits. |
| Root verification | Node 22.23.5, Next 16.4.6, production build, lint, standalone TypeScript check, Coach invariants and all 586 unit tests across 77 files passed. |
| Real database | All 33 web migrations applied to disposable PostgreSQL 17.11. Upgrading the November 18 candidate with seeded records produced the same schema as a fresh install and retained the grocery entry. All 14 SQL and two-session test files passed. Each migration matches its manifest checksum. |
| Browser automation | 37 Chromium preview cases, 5 mocked Coach cases and 38 compact browser cases across Chromium and WebKit passed against the standalone production build on loopback. These totals count browser executions, including repeated viewports. |
| Rendered routes | All 14 combinations of seven routes and two viewport widths (390 and 1280 CSS pixels) loaded with visible headings and no whole-page horizontal overflow. The suite also covers narrower and intermediate widths. |
| Account and Coach | Six additional Chromium password and outbound OAuth checks passed against a synthetic authentication provider. Browser tests cover incomplete recovery, barcode and photo confirmation through reload. The Coach suite includes account context isolation, audit/confirmation, usage reservation and tool persistence. |
| Release identity | The standalone artifact returned its exact SHA and HTTP 200 with synthetic Vercel and Fly identities. It returned an uncached HTTP 503 with conflicting identity. |
| Dependency reports | npm reported zero advisories in the root production and full graphs and dashboard graph. The separate development PDF generator had two low and one moderate advisory and no high or critical advisories. Its rendering fixture passed. Advisory results are dated snapshots. |
| Native | Local release-tool checks and native theme consistency passed. An Xcode build, App Store Connect upload and physical-device verification require a separate release exercise. |

## Observed hosted state

On November 20 the immutable Vercel deployment fuelwell-preview-5fvrxhbkx-rbarbieri13s-projects.vercel.app, fuelwell-preview.vercel.app and fuelwell-website.fly.dev each returned FuelWell's HTTP 503 with no-store at /.well-known/fuelwell-release. The current hosted build's source identity remains unknown. Vercel listed the latest inspected production entry as READY without a source SHA in that listing. The last documented TestFlight offer is build 202608120749. Present installability remains unverified.

GitHub reported RBarbieri13/FuelWell public with administrative permissions on the connected account. The card-level review is based on the supplied export. See START-HERE.md for the approval and acceptance order. The mobile candidate tests now read the authenticated account’s workout and meal records. A separate eight-run WebKit check reproduced stable active focus and keyboard clearance on the meal log. The local exercises used synthetic identities. Hosted Supabase, provider-side access and log retention, commercial terms, clinical approval, real paid inference, and a signed-device run remain outside this evidence. No customer-data or credential compromise was established.

The evidence directory contains selected logs, audit results and route screenshots. Browser traces in development-only experiments can differ from the final production-build results reported above.
