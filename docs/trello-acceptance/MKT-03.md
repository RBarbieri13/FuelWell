# MKT-03 | Replace stale founder welcome dates and approve recipient settings

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (mocked providers, throwaway local Postgres 17)

## Commands run
| Command | Result |
|---|---|
| npx vitest run tests/unit/founders-signup.test.ts tests/unit/founders-email.test.ts | 2 files, 20 tests passed |
| grep of src for dates, seasons, launch words | one stale claim: page.tsx:209 `Launching Fall 2026` |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| MKT-03.01 | gap | src/lib/email.ts:15-108 email copy is undated, and tests/unit/founders-email.test.ts snapshot test passed (`npx vitest run tests/unit/founders-signup.test.ts tests/unit/founders-email.test.ts`: 2 files, 20 tests passed)<br>grep of src found no campaign or launch date module; src/app/(marketing)/page.tsx:209 hard-codes `Launching Fall 2026`; email says 50 percent off for life (src/lib/email.ts:41) while founders-100-content.tsx:31 says rates hold only while subscribed | Campaign dates and offer wording live as scattered literals in pages and the email; there is no single reviewed module and the snapshot test does not cover the page copy. Note: Founder approval of the wording is owner-blocked (Founders terms and welcome dates approval) once the code reads it from one place. |
| MKT-03.02 | owner-blocked | src/lib/email.ts:125-135 and tests/unit/founders-email.test.ts: sender required (rejects without FOUNDERS_EMAIL_FROM), reply-to opt-in, CC deduplicated and recipient removed from CC, all with Resend mocked (`npx vitest run tests/unit/founders-signup.test.ts tests/unit/founders-email.test.ts`: 2 files, 20 tests passed)<br>No real send was made and no provider key was set in this pass | Founders terms and welcome dates approval: founders approve sender, reply-to and CC values, then a staging send can be checked (a real delivery also needs Provider spending ceiling and funded gateway). |
| MKT-03.03 | owner-blocked | tests/unit/founders-email.test.ts snapshot of subject, html and text passed (`npx vitest run tests/unit/founders-signup.test.ts tests/unit/founders-email.test.ts`: 2 files, 20 tests passed); recipient handling asserted in the same file<br>Approved current copy cannot be confirmed locally: no approved wording exists to compare against | Founders terms and welcome dates approval: founders sign off the email snapshot wording. |
| MKT-03.04 | gap | tests/unit/founders-email.test.ts asserts email html and text lack `early May` and `June 30`; passed<br>src/app/(marketing)/page.tsx:209 still renders `Launching Fall 2026 — lock in your spot now`, a calendar promise that is stale as of 2026-12-03<br>Other time words reviewed: src/components/footer.tsx:157 and v2/footer-v2.tsx:82 `Founded March 2026` is history; src/app/(marketing)/terms/page.tsx:56 lastUpdated `March 2026` is a legal date for Robert to review | The home page hero still promises `Launching Fall 2026`, which is stale on 2026-12-03. Note: Replacement wording needs Robert (Founders terms and welcome dates approval). |
| MKT-03.05 | verified | docs/trello-acceptance/MKT-03.md records commit, account mode none, commands with results and skipped checks |  |

## Skipped or blocked checks
Staging send with founder-approved sender, reply-to and CC not run: owner-blocked (Founders terms and welcome dates approval; real delivery also Provider spending ceiling and funded gateway). Approved wording does not exist to compare against.
