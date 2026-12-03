# Trello acceptance ledger: rules

Scope is the 2026-11-20 board export: 45 cards, 306 checklist items. `ledger.json` is the single record. `checklists/lane-N.md` holds the verbatim item text. One evidence file per card sits beside this file as `<CARD>.md`.

## States

State is per item, never per card.

| State | Rule |
|---|---|
| `verified` | A test or command that was run in this pass and seen to pass, or a `path:line` that was read in this pass and does what the item says. Acceptance items that can be tested locally need a test or command, not only a file line. |
| `gap` | The item can be proven on this Mac, and the code, test or document is missing, wrong or untested. Verify sweep only. Every gap ends as `fixed` or is dropped as false. |
| `fixed` | Was a gap. Changed in this run. A named test proves it. |
| `owner-blocked` | The item text itself needs a hosted service, a real device, a paid provider call, a repository admin action or an owner decision. Everything that can be proven locally about the item is already proven and cited. The entry names the one thing that unblocks it. |

If an item has a local half and a hosted half: local half missing means `gap`. Local half proven means `owner-blocked`, citing the local proof.

A mock or fixture test never upgrades a hosted, device or provider item to `verified`.

The line "Record the exact commit, account mode, test commands/results, and any skipped or blocked checks" appears on all 45 cards. It is `verified` when the card's evidence file records all four.

## What does not count as evidence

- `docs/handoff-20261203/ZACH-45.md` narrative, `VERIFICATION-*.md`, `RESULTS.txt`, the HTML tracker, anything under `private/`.
- Any earlier statement that a card is done, including code comments and commit messages.
- A test that exists but was not run in this pass.

## Owner unblockers (use these names)

GitHub sign-in. Repo visibility decision. Push and pull request approval. Branch protection setting. Staging database and two test accounts. Provider spending ceiling and funded gateway. Approved immutable deployment. New TestFlight build on a real iPhone. Web-first or native iOS decision. Health target limits approval. Food data rights approval. Founders terms and welcome dates approval. Privacy and retention rules approval. Notes from the Nov 24 call.

## Evidence file shape

```markdown
# <CARD> | <title>

- Commit: <full SHA of the checkout that was tested>
- Account mode: <preview sample user | local fixture accounts | none>

## Commands run
| Command | Result |

## Items
| ID | State | Evidence | Gap or unblocker |

## Skipped or blocked checks
```

## Hard limits

No push, pull request, merge to `main`, deploy, TestFlight upload, hosted database change, staging or live suite, paid provider call or visual baseline refresh. Card email addresses are never copied out of the raw export.
