# Local repository census
VERIFIED NOW: macOS git worktree list --porcelain, git for-each-ref refs/heads, git stash list and git --no-optional-locks status --porcelain=v1 --untracked-files=all. Snapshot before the handoff commit on 2026-12-03. Counts are path entries, not product changes. Checkouts with other remotes, ignored paths, and unmounted/remote sandboxes are outside this census. Status on the handoff checkout later includes only the new documentation. No historical working folder was edited.
| Worktree | Branch | Full HEAD | Dirty entries |
|---|---|---|---:|
| `/Users/robert.barbieri/.claude/projects-workspace/Fuelwell-product-orchestration` | `feature/fw-design-system-v2` | `df7d47406325bab223012c1b46f711216ff17f34` | 69 |
| `/Users/robert.barbieri/.claude/projects-workspace/Fuelwell/website` | `feature/continue-app-development` | `303e99333c51eaa01153e2ee5cc565eb4f1ffa3b` | 9 |
| `/Users/robert.barbieri/Developer/FuelWell` | `sync/vercel-live-ios-base-20260705-164438` | `3696b053c5be42eb1f752f300d2a03b26c9cdd96` | 18099 |
| `/Users/robert.barbieri/Developer/FuelWell-AppStore-Integration` | `release/fuelwell-appstore-20260809` | `e5ffaeac022528f0f799c4b2cd7c92d07efccd5f` | 1 |
| `/Users/robert.barbieri/Developer/FuelWell-Claude-Handoff-20261203` | `handoff/claude-code-20261203` | `5c2ef45d101ad709450de6080d32479d3a9e0877` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-Coach-Provider-Diagnostic` | `diagnostic/coach-provider-20260722` | `442117af49019e8c7713610510d157b692077a61` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-Graph-A11y` | `graph/a11y-drawer-20260809` | `1f75026715b29f73c873854a6ae48313fc6b78fe` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-Graph-CI` | `graph/root-ci-20260809` | `94c91732ee848cb936bce34963601915341c2079` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-Graph-CoachSecurity` | `graph/coach-security-20260809` | `cc4abe1c0ed35cf27a653d070b8dcc31315a2293` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-Graph-DataLifecycle` | `graph/data-lifecycle-20260809` | `e205ad84b065b54654d4c62dca952dcbb7687f23` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-Graph-ReleaseBrand` | `graph/release-branding-20260809` | `e61ce3e2699e4f7ba2ff3f1f28688634e51a05bf` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-Recovery-20260712` | `main` | `f06776301955f905824aaa5c5b4ff28858795996` | 3016 |
| `/Users/robert.barbieri/Developer/FuelWell-TestFlight-CI` | `feature/w9-testflight-ci` | `5c185569ef4841b8d78c69e02050585d4533f73e` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W1-Coach-Hardening` | `feature/w1-coach-proxy-hardening` | `2dcbe1823578484607e94e665705c5c6e166ef94` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W1-CoachProxyContract` | `feature/w1-coach-proxy-contract-hardening` | `23b85c17b60b0a152edde94875548509751f9e4c` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W10-Cockpit` | `feature/w10-execution-cockpit-readiness` | `ba36936bb56a04b300a1547927618d95ab16984f` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W2-MigrationManifest` | `feature/w2-migration-manifest-checks` | `89accb3bedf09fa8a3f5e9842838a98adf4755be` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W2-StagingEvidence` | `feature/w2-staging-schema-evidence` | `aafdfc10b341cb719b21425ed0c2922cf31563eb` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W4-AccountControls` | `feature/w4-account-controls` | `fb09ae28fdea0609ca9d24ab5a1de43e15474191` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W5-Coach` | `feature/w5-coach-brain-foundation` | `78c4068da48b0a1dfa7a247fa696887ceab68ad2` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W5-CoachBrain` | `feature/w5-coach-brain-context` | `56c81d911c80d525f93f0e29f98b2c555ea574b3` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W6-DeepDestinations` | `feature/w6-deep-destinations-and-affordances` | `d8b43eb2dbffdd8b0306e13ac7bda3ad3ba541f5` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W6-DetailFoundation` | `feature/w6-progress-activity-detail-foundation` | `d641e7a0cb7f898b37777d420e1a11456bbf4142` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W6-FeatureComplete` | `feature/w6-feature-completeness` | `79fbfcfaa14524723033b82124a8b6a16b002ea8` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W6-FeatureNavigation` | `feature/w2-sqlite-persistence-foundation` | `a1cd8d5e43b2bd34fd5439e6c3796921d6aa9b82` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W7-CIReadiness` | `feature/w7-ci-coverage-readiness` | `4795a8db5853ec53377f8b791b79a93caa533ede` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-W9-ReleaseEvidence` | `feature/w9-release-evidence-readiness` | `31998abc51c28cbaeb6013a4f1985b1c27ffb010` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-iOS-Mobile-Refinement` | `polish/ios-mobile-refinement-20260723` | `491dafb65570e79e3e528731eae6b7577fbe24d2` | 50616 |
| `/Users/robert.barbieri/Developer/FuelWell-live` | `(detached)` | `f06aac991cd2a60be4ff0efcbb106c5e74c7d792` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell-ui-polish` | `main` | `23041ad14510c98c4f237ced4aab6bf696d2a863` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell/.claude/worktrees/agent-a5c70cfed0a92246b` | `surf/parallel-detail` | `5b44035b0f78b3add5dd6ddeb74da32df269aece` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell/.claude/worktrees/agent-a84bba4edcf5e0224` | `surf/parallel-layout` | `9e47ca8a1dc0ce8cf29fc97c644e0400db67c437` | 0 |
| `/Users/robert.barbieri/Developer/FuelWell/.claude/worktrees/agent-af1817aa678d3aa17` | `surf/parallel-sizing` | `9fd765e5062db9f750b9858034abcb76fbb96be3` | 118 |
| `/Users/robert.barbieri/Documents/Codex/2026-09-10/what-is-the-difference-between-the/work/FuelWell-source` | `main` | `edb3707908d17f974271fb3317b9817e5bdd9440` | 0 |
| `/Users/robert.barbieri/FuelWell` | `feature/phase-0-realignment` | `040b3df52dd8e39f68828c5e322e0f9d2acc14c4` | 0 |

## /Users/robert.barbieri/.claude/projects-workspace/Fuelwell/website/.git
VERIFIED NOW: local branches (including duplicate pointers), registered worktrees including missing ones, and all stashes at collection:

```text
5a4905526d6920f50a581ab73ed7b34b7b058161 chore/branch-workflow-rules
31032860f26518030695a737d52d9f45b361d2c5 codex/merge-preview-to-main
161bd019229cb8b4c86d58d10100e31a0953866f feature/coach-agentic-overhaul
ca815480a8e773a3966c3ca3eb0550d65ac4d8be feature/contact-admin-linkedin
303e99333c51eaa01153e2ee5cc565eb4f1ffa3b feature/continue-app-development
0a82b5419acb8035c4c1d625e9206d718fd85b81 feature/founders-100-pricing-50-percent
a990104cbf45f3e13dd2f1a3dbefbdc44af3e8b2 feature/founders-50-off-pricing
5d9414467ae265bb4929af5cd887474d35d3b8ac feature/fuelwell-app-orchestration
df7d47406325bab223012c1b46f711216ff17f34 feature/fw-design-system-v2
d66a7b257eb63945ebf878f0562dbbbd2bef46c5 feature/hero-cta-and-pro-benefits
444335fad71744f45c50f47a5543037916902318 feature/logo-recolor-47e7b0
ae91fc5c6ac100ffe6036af3089348ab521f2682 feature/owner-dashboard
dbf59d9a5341703da83b1a5c8c338e2768fb3e2c feature/pricing-redesign-fyxer-style
8b8135f1c9548558f015334b294476f92cd82d23 feature/signup-pricing-and-max-fixes
4ca58b1cb25cdf216818596351bcd222cf5bf40c feature/website
edb3707908d17f974271fb3317b9817e5bdd9440 main

worktree /Users/robert.barbieri/.claude/projects-workspace/Fuelwell/website
HEAD 303e99333c51eaa01153e2ee5cc565eb4f1ffa3b
branch refs/heads/feature/continue-app-development

worktree /private/tmp/fuelwell-main-merge-1783191678
HEAD 31032860f26518030695a737d52d9f45b361d2c5
branch refs/heads/codex/merge-preview-to-main
prunable gitdir file points to non-existent location

worktree /private/tmp/fuelwell-public-founders-restore
HEAD edb3707908d17f974271fb3317b9817e5bdd9440
branch refs/heads/main
prunable gitdir file points to non-existent location

worktree /Users/robert.barbieri/.claude/projects-workspace/Fuelwell-product-orchestration
HEAD df7d47406325bab223012c1b46f711216ff17f34
branch refs/heads/feature/fw-design-system-v2

stash@{0} d7a50fcdee794b8329ea3edbb01faa37b83590c8 On feature/pricing-redesign-fyxer-style: WIP pricing-redesign-fyxer-style before isolating 50% fix
```

## /Users/robert.barbieri/Developer/FuelWell/.git
VERIFIED NOW: local branches (including duplicate pointers), registered worktrees including missing ones, and all stashes at collection:

```text
442117af49019e8c7713610510d157b692077a61 diagnostic/coach-provider-20260722
f3ed8a9e657d930fd1b32e2772ee913ae5d41037 feature/ai-agent-skills-library
b660ffdf8346e7babd7a8e39e5ba14e89fb0019a feature/bevel-design-migration
baae6017c74a3b4635a21e147408e6841bbd8b21 feature/design-skill-workflow
cd37031c68c51b1e92f5a975ee8c69a31c90e891 feature/fix-live-simulator-watch-main
16c7cf86e51b49b953e497c2679069493d98efd6 feature/fw-design-system-v2-ios
1308cce342b64ee6330e5bbbe7880bbf93ef5f4d feature/moonchild-project-setup
c64a3e183136dfe31d5e14958ae9c2420d3ad5c8 feature/phase-0-realignment
c79ce2d3e8ffdcdfa99be56578658860f99105f5 feature/phase-1-foundations
b035cf23881a1ab11bf312ce534016411d098bff feature/phase-2-architecture
7dc4604aec851fe23f65502e8ec362bf344f8350 feature/phase-2-architecture-main
bd581436aeac49aa6abc2922b60dd69f3106093b feature/phase-3-craft-complete
b52000edd035f5494bb0c04ba066da7a5f193d4b feature/phase-3-durable-meals-core
6194da1bd55433b01f6d4f63671a6b053fe02818 feature/phase-3-grocery-list
3cc77010163a6c010c88c0de8a5034f172e6831b feature/phase-3-macro-foundation
20639f6ac878cfce33bf4ddd65c6faca34d649fc feature/phase-3-meal-history
0c331c1a717555158e23501a33763c6e3aa33a1d feature/phase-3-meal-photo-capture
92ccbfec7cf6a352c15e581dc56b495e39499fb6 feature/phase-3-meals-nutrition-hub
257e0721e1fc53147e4040948662d2517b70548d feature/phase-3-nutrition-feature
a5fbe406144bab9233c0f5f105d4ccc269ab8449 feature/phase-3-onboarding-foundation
1d7d724e1710df4d8f80083f4313336f2daaee47 feature/phase-3-recipe-browser
ce885142e309aabcf7f5849c90f5c900f6cbeac1 feature/phase-3-restaurant-guidance
82c7180bd115b6a334fea37128bd985e14d9446d feature/phase-3-route-nutrition
e9788b7801f1fed10c84cf29136159992edce504 feature/phase-4-brand-fonts
7d134f631e053391a6db4853652b1ceed3f89002 feature/phase-4-component-gallery-dynamic-type
2d073482aef331b8d4d57e1a3920aba675b06f3f feature/phase-4-feature-state-coverage
6ae7de9c269e002890c47f3b21414cdb3d05a426 feature/phase-4-gallery-snapshot-baselines
caea30653a253074fc45bdd4b28ebc1fba5b72e0 feature/phase-4-kill-switch-readiness
afef6b1cfb87a48c936429470a323d429243a98b feature/phase-4-performance-runbook
b30d2bd7a67ac4ae2a86ebf56cba96cd170cb6ab feature/phase-4-quality-foundation
1f6dc270b3c804c9df0779a36e5e0cea44193054 feature/phase-4-release-gate-checker
a5740d563eaf82112671ec45b3c75d22e1ed03ed feature/phase-4-release-privacy-readiness
9db84d758a80e375bea5a807cc3ef8b89d960b2e feature/phase-4-staging-kill-switch-drill
3093e9362ff5bbe556485440e46eb95201e6f97b feature/phase-4-ui-accessibility-quality
32e45585be8cbb51dfcc9308cc27bc0deb94efc3 feature/phase-5-ship-foundations
a302cde6f2b2bfcd481d3d1903fc603a4d650d71 feature/phase-6-operate-readiness
564b674ef18eaef7b31ddbc2b7a4c8effc459ca6 feature/phase-7-commerce-account-linkage
acccd35605e9c17d3dba1435621902dc74d273f3 feature/phase-7-founding-100-foundations
16ea15cc3e715159eac73e04469f44157f9fc836 feature/phase-7-live-auth-session
fc3887fa9fc8a63e54e679b4a7b14f2a83fe0ccd feature/phase-7-live-commerce-rpc
981f32be46ab57aed97b09b82490b35a1eca8bad feature/phase-7-server-validation-endpoint
d573892a22cb23eb73c9eb29bcbf4b328a3b263c feature/testflight-bootstrap-api-key
eedef0cf85148e92d9b2634b652c131d58be31a7 feature/testflight-fast-upload
98f90e54f1eb2dc7ef9a12e980af3f37cca411e6 feature/testflight-fastlane-path-fix
bc2771593423383850d250796a00cd95fc5326f3 feature/testflight-signing-bootstrap
23b85c17b60b0a152edde94875548509751f9e4c feature/w1-coach-proxy-contract-hardening
e5a89514e566b06da7689621b5382a33a250245a feature/w1-coach-proxy-foundation
2dcbe1823578484607e94e665705c5c6e166ef94 feature/w1-coach-proxy-hardening
ba36936bb56a04b300a1547927618d95ab16984f feature/w10-execution-cockpit-readiness
89accb3bedf09fa8a3f5e9842838a98adf4755be feature/w2-migration-manifest-checks
743b39e8377b0420f3bb232e10ab329574c26caa feature/w2-schema-apply-foundation
a1cd8d5e43b2bd34fd5439e6c3796921d6aa9b82 feature/w2-sqlite-persistence-foundation
aafdfc10b341cb719b21425ed0c2922cf31563eb feature/w2-staging-schema-evidence
70d0d1ecfbb65a62f4bbe60eea7edca972a3ca4e feature/w3-live-dependency-toggle
fb09ae28fdea0609ca9d24ab5a1de43e15474191 feature/w4-account-controls
dd7f7e6d519a4845ccf4e2d3ada9b9eb5e01c75a feature/w4-auth-onboarding-profile-foundation
56c81d911c80d525f93f0e29f98b2c555ea574b3 feature/w5-coach-brain-context
78c4068da48b0a1dfa7a247fa696887ceab68ad2 feature/w5-coach-brain-foundation
82c1ecc39aefa9e43e49df3190e029c2d195ed99 feature/w6-closeout-readiness
d8b43eb2dbffdd8b0306e13ac7bda3ad3ba541f5 feature/w6-deep-destinations-and-affordances
79fbfcfaa14524723033b82124a8b6a16b002ea8 feature/w6-feature-completeness
4bc11c06ed50e4f442e9ce67e9adffdb337622dc feature/w6-feature-navigation-main
2df62d1f83b2e69b1ea49df580e17241ee6d5732 feature/w6-menu-help-hierarchy
d641e7a0cb7f898b37777d420e1a11456bbf4142 feature/w6-progress-activity-detail-foundation
4795a8db5853ec53377f8b791b79a93caa533ede feature/w7-ci-coverage-readiness
6f7fcbe14c52e9ee01f0564c5c45a6e4b7c2911e feature/w7-release-readiness-hardening
31998abc51c28cbaeb6013a4f1985b1c27ffb010 feature/w9-release-evidence-readiness
5c185569ef4841b8d78c69e02050585d4533f73e feature/w9-testflight-ci
19939e27a1177d2cdd9fdfed5c94a6a52a520f33 fix/phase-7-review-followup
1f75026715b29f73c873854a6ae48313fc6b78fe graph/a11y-drawer-20260809
cc4abe1c0ed35cf27a653d070b8dcc31315a2293 graph/coach-security-20260809
e205ad84b065b54654d4c62dca952dcbb7687f23 graph/data-lifecycle-20260809
e61ce3e2699e4f7ba2ff3f1f28688634e51a05bf graph/release-branding-20260809
94c91732ee848cb936bce34963601915341c2079 graph/root-ci-20260809
f06776301955f905824aaa5c5b4ff28858795996 main
491dafb65570e79e3e528731eae6b7577fbe24d2 polish/ios-mobile-refinement-20260723
107bc7e264812ca6f9a99ea122e354fe0c972530 recovery/testflight-parity-20260712
e5ffaeac022528f0f799c4b2cd7c92d07efccd5f release/fuelwell-appstore-20260809
da34033af83520424166e3ad6cb27735421956d7 surf/consolidated
a0538657fcd9a089707309577bf306e182943a8d surf/ios-responsive-ux-recovery
5b44035b0f78b3add5dd6ddeb74da32df269aece surf/parallel-detail
9e47ca8a1dc0ce8cf29fc97c644e0400db67c437 surf/parallel-layout
9fd765e5062db9f750b9858034abcb76fbb96be3 surf/parallel-sizing
db487f8e20e0c83030d64f2d299f42f2eda98ac4 surf/ui-polish-refine
3696b053c5be42eb1f752f300d2a03b26c9cdd96 sync/vercel-live-ios-base-20260705-164438
3696b053c5be42eb1f752f300d2a03b26c9cdd96 worktree-agent-a5c70cfed0a92246b
3696b053c5be42eb1f752f300d2a03b26c9cdd96 worktree-agent-a84bba4edcf5e0224
3696b053c5be42eb1f752f300d2a03b26c9cdd96 worktree-agent-af1817aa678d3aa17

worktree /Users/robert.barbieri/Developer/FuelWell
HEAD 3696b053c5be42eb1f752f300d2a03b26c9cdd96
branch refs/heads/sync/vercel-live-ios-base-20260705-164438

worktree /private/tmp/fuelwell-auth-candidate-20260718-134558
HEAD 7da36ace09ea8ebae3926606af4142a04bbffeb0
detached
prunable gitdir file points to non-existent location

worktree /Users/robert.barbieri/Developer/FuelWell-AppStore-Integration
HEAD e5ffaeac022528f0f799c4b2cd7c92d07efccd5f
branch refs/heads/release/fuelwell-appstore-20260809

worktree /Users/robert.barbieri/Developer/FuelWell-Coach-Provider-Diagnostic
HEAD 442117af49019e8c7713610510d157b692077a61
branch refs/heads/diagnostic/coach-provider-20260722

worktree /Users/robert.barbieri/Developer/FuelWell-Graph-A11y
HEAD 1f75026715b29f73c873854a6ae48313fc6b78fe
branch refs/heads/graph/a11y-drawer-20260809

worktree /Users/robert.barbieri/Developer/FuelWell-Graph-CI
HEAD 94c91732ee848cb936bce34963601915341c2079
branch refs/heads/graph/root-ci-20260809

worktree /Users/robert.barbieri/Developer/FuelWell-Graph-CoachSecurity
HEAD cc4abe1c0ed35cf27a653d070b8dcc31315a2293
branch refs/heads/graph/coach-security-20260809

worktree /Users/robert.barbieri/Developer/FuelWell-Graph-DataLifecycle
HEAD e205ad84b065b54654d4c62dca952dcbb7687f23
branch refs/heads/graph/data-lifecycle-20260809

worktree /Users/robert.barbieri/Developer/FuelWell-Graph-ReleaseBrand
HEAD e61ce3e2699e4f7ba2ff3f1f28688634e51a05bf
branch refs/heads/graph/release-branding-20260809

worktree /Users/robert.barbieri/Developer/FuelWell-iOS-Mobile-Refinement
HEAD 491dafb65570e79e3e528731eae6b7577fbe24d2
branch refs/heads/polish/ios-mobile-refinement-20260723

worktree /Users/robert.barbieri/Developer/FuelWell-live
HEAD f06aac991cd2a60be4ff0efcbb106c5e74c7d792
detached

worktree /Users/robert.barbieri/Developer/FuelWell-Recovery-20260712
HEAD f06776301955f905824aaa5c5b4ff28858795996
branch refs/heads/main

worktree /Users/robert.barbieri/Developer/FuelWell-TestFlight-CI
HEAD 5c185569ef4841b8d78c69e02050585d4533f73e
branch refs/heads/feature/w9-testflight-ci

worktree /Users/robert.barbieri/Developer/FuelWell-W1-Coach-Hardening
HEAD 2dcbe1823578484607e94e665705c5c6e166ef94
branch refs/heads/feature/w1-coach-proxy-hardening

worktree /Users/robert.barbieri/Developer/FuelWell-W1-CoachProxyContract
HEAD 23b85c17b60b0a152edde94875548509751f9e4c
branch refs/heads/feature/w1-coach-proxy-contract-hardening

worktree /Users/robert.barbieri/Developer/FuelWell-W10-Cockpit
HEAD ba36936bb56a04b300a1547927618d95ab16984f
branch refs/heads/feature/w10-execution-cockpit-readiness

worktree /Users/robert.barbieri/Developer/FuelWell-W2-MigrationManifest
HEAD 89accb3bedf09fa8a3f5e9842838a98adf4755be
branch refs/heads/feature/w2-migration-manifest-checks

worktree /Users/robert.barbieri/Developer/FuelWell-W2-StagingEvidence
HEAD aafdfc10b341cb719b21425ed0c2922cf31563eb
branch refs/heads/feature/w2-staging-schema-evidence

worktree /Users/robert.barbieri/Developer/FuelWell-W4-AccountControls
HEAD fb09ae28fdea0609ca9d24ab5a1de43e15474191
branch refs/heads/feature/w4-account-controls

worktree /Users/robert.barbieri/Developer/FuelWell-W5-Coach
HEAD 78c4068da48b0a1dfa7a247fa696887ceab68ad2
branch refs/heads/feature/w5-coach-brain-foundation

worktree /Users/robert.barbieri/Developer/FuelWell-W5-CoachBrain
HEAD 56c81d911c80d525f93f0e29f98b2c555ea574b3
branch refs/heads/feature/w5-coach-brain-context

worktree /Users/robert.barbieri/Developer/FuelWell-W6-DeepDestinations
HEAD d8b43eb2dbffdd8b0306e13ac7bda3ad3ba541f5
branch refs/heads/feature/w6-deep-destinations-and-affordances

worktree /Users/robert.barbieri/Developer/FuelWell-W6-DetailFoundation
HEAD d641e7a0cb7f898b37777d420e1a11456bbf4142
branch refs/heads/feature/w6-progress-activity-detail-foundation

worktree /Users/robert.barbieri/Developer/FuelWell-W6-FeatureComplete
HEAD 79fbfcfaa14524723033b82124a8b6a16b002ea8
branch refs/heads/feature/w6-feature-completeness

worktree /Users/robert.barbieri/Developer/FuelWell-W6-FeatureNavigation
HEAD a1cd8d5e43b2bd34fd5439e6c3796921d6aa9b82
branch refs/heads/feature/w2-sqlite-persistence-foundation

worktree /Users/robert.barbieri/Developer/FuelWell-W7-CIReadiness
HEAD 4795a8db5853ec53377f8b791b79a93caa533ede
branch refs/heads/feature/w7-ci-coverage-readiness

worktree /Users/robert.barbieri/Developer/FuelWell-W9-ReleaseEvidence
HEAD 31998abc51c28cbaeb6013a4f1985b1c27ffb010
branch refs/heads/feature/w9-release-evidence-readiness

worktree /Users/robert.barbieri/Developer/FuelWell/.claude/worktrees/agent-a5c70cfed0a92246b
HEAD 5b44035b0f78b3add5dd6ddeb74da32df269aece
branch refs/heads/surf/parallel-detail

worktree /Users/robert.barbieri/Developer/FuelWell/.claude/worktrees/agent-a84bba4edcf5e0224
HEAD 9e47ca8a1dc0ce8cf29fc97c644e0400db67c437
branch refs/heads/surf/parallel-layout

worktree /Users/robert.barbieri/Developer/FuelWell/.claude/worktrees/agent-af1817aa678d3aa17
HEAD 9fd765e5062db9f750b9858034abcb76fbb96be3
branch refs/heads/surf/parallel-sizing

stash@{0} ef0d8f805ec0865b5a60bba478412397fe98ded5 WIP on surf/ios-responsive-ux-recovery: 8130d1a coach-graph: safety-boundaries — 7 new health-boundary rules, 14-prompt red-team suite
```

## /Users/robert.barbieri/Developer/FuelWell-Claude-Handoff-20261203/.git
VERIFIED NOW: local branches (including duplicate pointers), registered worktrees including missing ones, and all stashes at collection:

```text
9a72d1a7ed0d32c2a0d8e8910ff482aa88445581 archive/historical-reference-drafts
5c2ef45d101ad709450de6080d32479d3a9e0877 handoff/claude-code-20261203
edb3707908d17f974271fb3317b9817e5bdd9440 main
a810b4f441ab7cc5ce4f840a6d65ca99cc3baa0f stabilization/consultant-integration-20261118
5c2ef45d101ad709450de6080d32479d3a9e0877 stabilization/trello-20261120

worktree /Users/robert.barbieri/Developer/FuelWell-Claude-Handoff-20261203
HEAD 5c2ef45d101ad709450de6080d32479d3a9e0877
branch refs/heads/handoff/claude-code-20261203

(no stashes)
```

## /Users/robert.barbieri/Developer/FuelWell-ui-polish/.git
VERIFIED NOW: local branches (including duplicate pointers), registered worktrees including missing ones, and all stashes at collection:

```text
23041ad14510c98c4f237ced4aab6bf696d2a863 main

worktree /Users/robert.barbieri/Developer/FuelWell-ui-polish
HEAD 23041ad14510c98c4f237ced4aab6bf696d2a863
branch refs/heads/main

(no stashes)
```

## /Users/robert.barbieri/Documents/Codex/2026-09-10/what-is-the-difference-between-the/work/FuelWell-source/.git
VERIFIED NOW: local branches (including duplicate pointers), registered worktrees including missing ones, and all stashes at collection:

```text
edb3707908d17f974271fb3317b9817e5bdd9440 main

worktree /Users/robert.barbieri/Documents/Codex/2026-09-10/what-is-the-difference-between-the/work/FuelWell-source
HEAD edb3707908d17f974271fb3317b9817e5bdd9440
branch refs/heads/main

(no stashes)
```

## /Users/robert.barbieri/FuelWell/.git
VERIFIED NOW: local branches (including duplicate pointers), registered worktrees including missing ones, and all stashes at collection:

```text
040b3df52dd8e39f68828c5e322e0f9d2acc14c4 feature/phase-0-realignment
a5d6f44b22f0f997b3d76d6c8431d04be23f1a0e main

worktree /Users/robert.barbieri/FuelWell
HEAD 040b3df52dd8e39f68828c5e322e0f9d2acc14c4
branch refs/heads/feature/phase-0-realignment

(no stashes)
```

Exact dirty paths are in private/local-inventory.json.gz.cms, protected because historical checkouts include unrelated local filenames. Unattributed old changes are neither candidate evidence nor safe to stage. No uncommitted feature patch was found in either November archive; the sole difference between its curated worktree and Git is the expanded export-subst source stamp.
