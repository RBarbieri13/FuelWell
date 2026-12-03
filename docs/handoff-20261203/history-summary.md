# FuelWell branch reconciliation

The published main branch is `edb3707`. The App Store release branch is `e5ffaea`. They last shared `2bfee4e`. Main added four commits for the restored Founders site and its public design system. The release branch added 54 commits covering account controls, Coach confirmations, meal plans, release gates, branding and TestFlight checks. Integration merge `d3e9266` retains both original parents. The only paths edited on both sides were the marketing homepage and the two npm package files.

## What happened to the other branches

All 111 remote branch tips and 111 pull requests were inventoried. Fourteen tips were already ancestors of main. Another 79 were reachable through pull-request heads whose merge commits landed on main. This includes squashed branches, whose original commit IDs normally do not appear in main. Those figures establish historical incorporation. They do not imply that every old file still belongs in the current application. Eighteen branches, including the release branch, received individual content review.

| Work reviewed | Result |
| --- | --- |
| Architecture, commerce, food database and navigation | Phase 2's 25-file diff landed through #31. Phase 7's four review changes landed through #63. The food database and its orchestration plan originally landed byte-for-byte in cf20cc5. Closed #82's navigation was retargeted and delivered in #83, then extended. |
| Coach design branches | The three merge commits for #104, #106 and #107 have the same trees as their second parents. All three second parents are already on main. |
| Open iOS #105 and #108 | These propose native SwiftUI theme, card and screen changes. The current shipping shell renders the web application. #108 references three packages absent from the present tree. Current web routes cover workouts, daily review, photos and Coach actions. The original open proposals remain available if the native UI is revived. |
| Intermediate TestFlight, logo and carousel work | Later release workflows and reviewed brand/site commits supersede their CI experiments, temporary image uploads and older frame sizing. |
| Founders restoration | Main restored the site and kept the welcome email implementation, but the signup form reverted six agreed prices and continued mailing the old June date. Source ports restore the six prices from #24, remove the expired promise, preserve the current generic duplicate response and send a welcome only after a new Founders insert. The alternate public preview now uses the same prices and labels its sample availability. Its original URLs use their own layout. The empty local configuration template is updated for today's runtime. |
| Research, cross-project tool catalog and closed Phase 0 handoff | Original blobs are preserved in the separate verified historical reference bundle, including the five research files, tool catalog and handoff. The active app does not inherit outdated checkout instructions or unfinished competitor pricing research. |

GitHub reports 106 merged, three closed without merging (#27, #30, #82), and two still open (#105 and #108). Of the 106 merged PRs, 102 historical merge commit IDs are ancestors of published main. Four were aimed at other branches. Each of those four is reconciled above. Neither open PR was closed.

There is no published ref for the earlier stabilization commit `9ddadcdb9d99b05db52590bc329f426dbff3d1d8`. The local FuelWell checkout had a clone-only reflog; Git rejected an exact-object fetch and the GitHub commit endpoint returned 422. Its original bytes cannot be compared without another clone, bundle or patch containing them.

The accompanying TSVs list every branch, PR and release commit separately. The standalone Git bundle contains the archival branch `archive/historical-reference-drafts`. It can be cloned without further history.

The Founders migration leaves existing registrations and historical owner links in place. Local PostgreSQL tests verified new account-link requests against the signed email, clean provisioning, duplicate suppression, and public aggregate-only visibility. They do not attest to the state of the hosted database or repair any incorrect preexisting owner association.

On integrated build `a810b4f`, 21 Chromium checks passed across 320, 393 and 1440 pixels. All four alternate public routes preserved their URLs with one header, main and footer. The Founders page rendered a mocked aggregate of 12 and omitted an unavailable count. The signup form showed all six restored rates. No page had horizontal overflow. No live records or mail were involved.

## Restore original branches

The separate `fuelwell-original-branches-and-prs.bundle` contains the original 111 branch tips and 111 pull-request heads. Its pack contains 840 objects, including 184 original commits. Of these, 808 are exclusive to the branch histories. Another 31 small trees and one 29,172-byte blob also occur in older upstream history. Its only prerequisites are the published main commit `edb3707908d17f974271fb3317b9817e5bdd9440` and release commit `e5ffaeac022528f0f799c4b2cd7c92d07efccd5f`. A clone with the integrated branch's full history already contains both. The bundle occupies 140,064,133 bytes. Its SHA-256 is `4fe80181feab1f580d862d7367ff36fc46958b676ec1e830b102eae88c899b1d`.

From a repository containing those prerequisites, the following reads the bundle and restores the recorded tips under a separate namespace.

```sh
git bundle verify /path/to/fuelwell-original-branches-and-prs.bundle
git fetch /path/to/fuelwell-original-branches-and-prs.bundle \
  'refs/heads/*:refs/archive/fuelwell/heads/*' \
  'refs/pull/*:refs/archive/fuelwell/pull/*'
git show --stat refs/archive/fuelwell/pull/108/head
```

A clean local restoration matched every original ref and read all 840 packed objects with network fetching disabled. `all-remote-ref-map.tsv` lists the expected SHA for each name. To open the smaller independent reference collection, run `git clone -b archive/historical-reference-drafts /path/to/fuelwell-historical-reference.bundle historical-reference`.
