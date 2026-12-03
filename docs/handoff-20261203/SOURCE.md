# Source recovery and branch ownership

**VERIFIED NOW, 2026-12-03.** Start in `/Users/robert.barbieri/Developer/FuelWell-Claude-Handoff-20261203`, not the umbrella `/Users/robert.barbieri/.claude/projects-workspace/Fuelwell`. Commands below are run in that checkout. `git remote get-url origin` returned `https://github.com/RBarbieri13/FuelWell.git`; Git transport for writing is `git@github.com:RBarbieri13/FuelWell.git`. The HTTPS read worked but the noninteractive HTTPS push dry run lacked a username. The SSH atomic dry run accepted four new refs. No pull request or main update is part of this handoff.

| Ref | Exact revision recovered or read | Purpose |
|---|---|---|
| `main` on origin | edb3707908d17f974271fb3317b9817e5bdd9440 | Public Founders marketing baseline; not the integrated candidate |
| `release/fuelwell-appstore-20260809` on origin | e5ffaeac022528f0f799c4b2cd7c92d07efccd5f | Older August release, an ancestor, not latest |
| `stabilization/consultant-integration-20261118` | a810b4f441ab7cc5ce4f840a6d65ca99cc3baa0f | November 18 candidate combining both lines |
| `stabilization/trello-20261120` | 5c2ef45d101ad709450de6080d32479d3a9e0877 | November 20 product source; leave the ref at the tested revision |
| `archive/historical-reference-drafts` | 9a72d1a7ed0d32c2a0d8e8910ff482aa88445581 | Independent archive of seven historical docs plus index, no product ancestry implied |
| `handoff/claude-code-20261203` | Resolve its own documentation commit with `git rev-parse HEAD` after checkout | Start here; product parent is the November 20 tip. A document cannot contain the hash of the commit that contains its own final bytes. Compare to the delivery receipt. |

**VERIFIED NOW (recovery commands and readback):**

```text
git bundle list-heads <each bundle>            -> the three preservation refs and full SHAs above
git bundle verify <each bundle>                -> "is okay" for all three
shasum -a 256 -c BUNDLE-SHA256.txt             -> fuelwell-board.bundle: OK
shasum -a 256 -c SHA256SUMS.txt                -> all 16 November 18 payload entries OK
git rev-parse 'stabilization/trello-20261120^{tree}' -> 49bb13c635cc63e49fbd3f8f576e48539a93ffdd
git rev-list --left-right --count origin/main...origin/release/fuelwell-appstore-20260809 -> 4 54
git merge-base origin/main origin/release/fuelwell-appstore-20260809 -> 2bfee4e8de9f7fbe8acf1be386d9759d34c51b5a
git log --merges --format='%H %s' origin/main..stabilization/consultant-integration-20261118 -> includes d3e92660b5bbab5eb81fd980a1028024a4bb845f (history integration)
git rev-list --count stabilization/consultant-integration-20261118..stabilization/trello-20261120 -> 7
git rev-list --count origin/main..stabilization/trello-20261120 -> 90
git status --short --branch --untracked-files=all immediately after restore -> ## handoff/claude-code-20261203 (no paths)
git worktree list --porcelain -> one worktree in this new clone, under /Users/robert.barbieri/Developer as above
git stash list -> empty in this new clone
```

**VERIFIED NOW:** The authenticated historical chat was titled *FuelWell Stabilization Review*. Its downloadable November artifacts were not ordinary files under the five checkout paths named by Robert. The archived `evidence/qa-unit.log` and `evidence/shipping-verifier.log` record the original hosted paths `/workspace/scratch/e4f30c25751a/FuelWell-board` and `/workspace/scratch/e4f30c25751a/FuelWell-verify`. The original scratch VM's present status, stashes, reflogs, uncommitted leftovers and exact November 18 working directory are **unknown**; inspect a surviving original VM if one exists. Do not infer that today's clean restored checkout proves that all temporary historical agent worktrees were clean.

**VERIFIED NOW:** The named November 18 and 20 ZIPs and the standalone HTML were retrieved from Robert's private file library into `/Users/robert.barbieri/Downloads`. `git ls-tree -r -z` plus Git blob digests compared against every ordinary source entry in the November 20 ZIP: 957 identical; only `tools/release/source-commit.txt` differs, deliberately expanded by `git check-attr export-subst -- tools/release/source-commit.txt` -> `set`. The curated source ZIP omits 1,671 paths present in the Git tree; the restored Git bundle, not a copy of the ZIP directory, is the authoritative source. No uncommitted candidate source overlay was found in the package. No earlier clone's dirt was attributed to this November candidate. Do not mass-stage the Mac.

**VERIFIED NOW:** [WORKTREES.md](WORKTREES.md) covers six Git databases, 35 materialized same-origin checkouts, their local branches, registered worktrees and two historical stashes. Its scope is listed in the sealed census. Seven historical checkouts had 71,928 status entries before this documentation batch. The bulk are untracked, not evidence of outstanding November changes. The named website checkout, Developer/FuelWell, the July Recovery checkout, product-orchestration and ~/FuelWell are not starting points. Keep local work, do not delete, reset or promote it. The older test comparison clone at `/private/tmp/fuelwell-handoff-20261203.wKIwBE/nov18-test` is a disposable verification checkout, not an authoritative development branch. The Nov 18 [branch](branch-reconciliation.tsv), [PR](pull-request-reconciliation.tsv), [release](release-commits.tsv) and [222 original ref](all-remote-ref-map.tsv) lists are preserved historical records; they are not 222 unpublished release branches.

**VERIFIED NOW, private material:** both original board exports are present byte-for-byte in encrypted CMS envelopes in [private/](private/). The board is workspace-restricted. Each raw export has 52 nonempty card-mail fields, plus membership and activity metadata. The ordinary HTML and 45-card register have no such addresses. The board exports differ in checklist serialization, member metadata and last-view data; normalized titles, card numbers, short URLs and all 306 actionable checklist entries match exactly. The unencrypted originals remain at `/Users/robert.barbieri/Downloads/bEU9o5Wx - fuelwell.json` (SHA-256 `54051cbdfe75e353ca85e6f1f1ee13e0ef3ffda2fcbffe645182c108ae0075c3`) and `/Users/robert.barbieri/Downloads/bEU9o5Wx - fuelwell (1).json` (`fc16e0326080e8063c7cf47a776128d39c6b20dc67191a06ca2dca01bf7fb237`). For a cold Mac session, use the originals or the following read-only commands. The private decryption key is **not** in Git or the delivery ZIP. On another machine Robert must transfer it separately through a private channel; it is not needed to read the actionable tracker or run the code.

```sh
cd /Users/robert.barbieri/Developer/FuelWell-Claude-Handoff-20261203
K=/Users/robert.barbieri/.fuelwell/handoff-20261203/recipient.key
openssl cms -decrypt -binary -inform DER -inkey "$K" -in 'docs/handoff-20261203/private/bEU9o5Wx - fuelwell.json.cms' | shasum -a 256
openssl cms -decrypt -binary -inform DER -inkey "$K" -in docs/handoff-20261203/private/local-inventory.json.gz.cms | gzip -dc | jq '.checkouts[]|{path,branch,head,status}'
```

**VERIFIED NOW (bootstrap):** From another machine, clone `git@github.com:RBarbieri13/FuelWell.git` and switch to `handoff/claude-code-20261203`; check its first parent equals the November 20 SHA. On Robert's Mac the clone already exists. If origin ever loses the refs, restore the originals into a full clone containing public main:

```sh
cd /Users/robert.barbieri/Developer/FuelWell-Claude-Handoff-20261203
B=$(mktemp -d)
unzip -q ~/Downloads/FuelWell-1.4.0-Stabilization-2026-11-18.zip '*.bundle' -d "$B"
unzip -q ~/Downloads/FuelWell-1.4.0-Board-Candidate-2026-11-20.zip fuelwell-board.bundle -d "$B"
git fetch "$B/fuelwell-candidate.bundle" 'refs/heads/*:refs/heads/*'
git fetch "$B/fuelwell-board.bundle" 'refs/heads/*:refs/heads/*'
git fetch "$B/fuelwell-historical-reference.bundle" 'refs/heads/*:refs/heads/*'
```

**REPORTED EARLIER:** See [history-summary.md](history-summary.md) for what was incorporated, squashed, deliberately archived, or abandoned. It records an even older prototype object, `9ddadcdb9d99b05db52590bc329f426dbff3d1d8`, as unavailable, and a separate historical 222-ref bundle. Neither is required to restore the two November candidates. The separate 222-ref binary was not part of the retrieved ZIPs: use the preserved ref map or obtain its original independent archive if a superseded PR requires bit-identical recovery.
