# Dependency review, 20 November 2026

The consultant baseline used FuelWell 1.4.0 at `edb3707908d17f974271fb3317b9817e5bdd9440`. The reviewed root package-lock.json comes from integration candidate `a810b4f441ab7cc5ce4f840a6d65ca99cc3baa0f`. The November 20 follow-up changed the container to install from that lock with npm, then audited each deployable independently. Counts are npm package entries and can include inherited advisories. This review checked resolved versions and package boundaries. Hosted asset identity and runtime acceptance still need separate release evidence.

## Root application

| Audit | Baseline | 20 November rerun |
| --- | --- | --- |
| `npm audit --omit=dev` | 2 critical, 13 high, 12 moderate, 8 low | 0, across 200 production entries as reported by npm |
| `npm audit` | 2 critical, 14 high, 21 moderate, 8 low | 0, across 679 total entries as reported by npm |

The November 18 review recorded 17 high development entries through one picomatch advisory, GHSA-fc5q-39xc-vjpf. The November 20 full and production scans both returned zero. CI continues to check the full graph. On 3 December two advisories published after that rerun (`ws`, `cross-spawn`) were triaged in the rows below; `npm audit --omit=dev --audit-level=high` and `npm audit --audit-level=high` then exit 0.

| Baseline package | Severity | Applicability and disposition in the reviewed root lock | Baseline high/critical advisories |
| --- | --- | --- | --- |
| `@modelcontextprotocol/sdk` | High | No entry in root lock. Removed with the CLI dependency tree. | [GHSA-22jm-h49p-29qw](https://github.com/advisories/GHSA-22jm-h49p-29qw), [GHSA-46jr-4wx8-v453](https://github.com/advisories/GHSA-46jr-4wx8-v453), [GHSA-6qxp-vccf-f47h](https://github.com/advisories/GHSA-6qxp-vccf-f47h), [GHSA-f897-62hf-6gxq](https://github.com/advisories/GHSA-f897-62hf-6gxq) |
| `body-parser` | High | No entry in root lock. Removed with the CLI dependency tree. | [GHSA-27r3-jxmh-p828](https://github.com/advisories/GHSA-27r3-jxmh-p828) |
| `brace-expansion` | High | Updated to 1.1.22 (dev), 5.0.13 (dev). Outside the reported ranges. | [GHSA-3jxr-9vmj-r5cp](https://github.com/advisories/GHSA-3jxr-9vmj-r5cp), [GHSA-6j4f-fj2g-mc7p](https://github.com/advisories/GHSA-6j4f-fj2g-mc7p), [GHSA-mh99-v99m-4gvg](https://github.com/advisories/GHSA-mh99-v99m-4gvg), [GHSA-qhr7-859c-m2p7](https://github.com/advisories/GHSA-qhr7-859c-m2p7), [GHSA-rgw5-rvv9-x895](https://github.com/advisories/GHSA-rgw5-rvv9-x895) |
| `browserslist` | High | Updated to 4.29.6 (dev). Outside the reported ranges. | [GHSA-73wf-gq98-2v4g](https://github.com/advisories/GHSA-73wf-gq98-2v4g), [GHSA-c83g-rgw3-j3cx](https://github.com/advisories/GHSA-c83g-rgw3-j3cx) |
| `cross-spawn` | Critical | Added 3 December 2026, after the 20 November rerun. Development only, reached through `eslint`. Updated from 7.0.6 to 7.1.2 (dev) by a lock-only update within the existing `^7` range. Outside the reported range 7.0.0 to 7.0.6. | [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) |
| `fast-uri` | High | No entry in root lock. Removed with the CLI dependency tree. | [GHSA-4c8g-83qw-93j6](https://github.com/advisories/GHSA-4c8g-83qw-93j6), [GHSA-7p8r-x3mc-p8w7](https://github.com/advisories/GHSA-7p8r-x3mc-p8w7), [GHSA-f65p-4m7j-42xc](https://github.com/advisories/GHSA-f65p-4m7j-42xc), [GHSA-fph4-wmhf-6fwf](https://github.com/advisories/GHSA-fph4-wmhf-6fwf), [GHSA-jqff-g426-hqxp](https://github.com/advisories/GHSA-jqff-g426-hqxp), [GHSA-qw65-cvwx-89v3](https://github.com/advisories/GHSA-qw65-cvwx-89v3), [GHSA-v2hh-gcrm-f6hx](https://github.com/advisories/GHSA-v2hh-gcrm-f6hx) |
| `ip-address` | High | No entry in root lock. Removed with the CLI dependency tree. | [GHSA-mwp4-54f8-5fhr](https://github.com/advisories/GHSA-mwp4-54f8-5fhr) |
| `js-yaml` | High | Updated to 4.3.2 (dev). Outside the reported ranges. | [GHSA-2883-xcg3-v3hh](https://github.com/advisories/GHSA-2883-xcg3-v3hh), [GHSA-52cp-r559-cp3m](https://github.com/advisories/GHSA-52cp-r559-cp3m), [GHSA-5p4m-2wfm-xmqj](https://github.com/advisories/GHSA-5p4m-2wfm-xmqj) |
| `nanoid` | High | Updated to 3.3.20 (runtime). Outside the reported ranges. | [GHSA-28wg-ghj8-5hjv](https://github.com/advisories/GHSA-28wg-ghj8-5hjv), [GHSA-2v37-7h3g-55p8](https://github.com/advisories/GHSA-2v37-7h3g-55p8) |
| `next` | Critical | Updated to 16.4.6 (runtime). Outside the reported ranges. | [GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw), [GHSA-2xp9-vwfh-vxw4](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4), [GHSA-673q-mjm6-r5xr](https://github.com/advisories/GHSA-673q-mjm6-r5xr), [GHSA-6gpp-xcg3-4w24](https://github.com/advisories/GHSA-6gpp-xcg3-4w24), [GHSA-89xv-2m56-2m9x](https://github.com/advisories/GHSA-89xv-2m56-2m9x), [GHSA-cjq9-62q9-8jv4](https://github.com/advisories/GHSA-cjq9-62q9-8jv4), [GHSA-m99w-x7hq-7vfj](https://github.com/advisories/GHSA-m99w-x7hq-7vfj), [GHSA-p293-qw3h-jr36](https://github.com/advisories/GHSA-p293-qw3h-jr36), [GHSA-p3m5-59mp-jv5r](https://github.com/advisories/GHSA-p3m5-59mp-jv5r), [GHSA-p9j2-gv94-2wf4](https://github.com/advisories/GHSA-p9j2-gv94-2wf4), [GHSA-vcvr-r3jv-pc5j](https://github.com/advisories/GHSA-vcvr-r3jv-pc5j) |
| `postcss` | High | Updated to 8.5.23 (runtime), 8.5.33 (dev). Outside the reported ranges. | [GHSA-6g55-p6wh-862q](https://github.com/advisories/GHSA-6g55-p6wh-862q), [GHSA-r28c-9q8g-f849](https://github.com/advisories/GHSA-r28c-9q8g-f849) |
| `proxy-addr` | Critical | No entry in root lock. Removed with the CLI dependency tree. | [GHSA-jqcg-44mw-7w3h](https://github.com/advisories/GHSA-jqcg-44mw-7w3h) |
| `shadcn` | High | CLI removed from application dependencies. Marketing CSS imports the vendored stylesheet. Checked-in components build with the root toolchain. | Inherited through the CLI dependency tree. |
| `sharp` | High | Updated to 0.35.5 (runtime). Outside the reported ranges. | [GHSA-f88m-g3jw-g9cj](https://github.com/advisories/GHSA-f88m-g3jw-g9cj), [GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c), [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) |
| `source-map-js` | High | Updated to 1.2.2 (runtime). Outside the reported ranges. | [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) |
| `vite` | High | Updated to 8.3.8 (dev). Outside the reported ranges. | [GHSA-587h-7wmj-h5pm](https://github.com/advisories/GHSA-587h-7wmj-h5pm) |
| `zod` | High | Updated to 4.6.7 (runtime). Outside the reported ranges. | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| `ws` | High | Added 3 December 2026, after the 20 November rerun. Runtime, reached through `@supabase/supabase-js` and `@supabase/realtime-js`. Updated from 8.21.0 to 8.23.1 (runtime) by a lock-only update within the existing range. Outside the reported range 8.0.0 to 8.22.2. | [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) |

## Independent tools

| Owner and scope | Initial full scan | Change and disposition |
| --- | --- | --- |
| Build dashboard maintainer, separate Next.js application | Next critical, sharp and PostCSS high | Advanced Next to 16.4.6 and React / React DOM to 19.2.9, matching the reviewed root versions. The independent locked full audit now returns zero. Its production build passed. |
| Document tooling maintainer, offline PDF generator | Mermaid and sharp high, KaTeX low, UUID moderate | Updated Mermaid 10.9.1 to 10.9.8 and sharp 0.34.5 to 0.35.5. Full scan now reports zero critical/high. A fixture rendered Markdown and a Mermaid diagram into a one-page PDF. |
| PDF transitive residuals | KaTeX and its parent Mermaid low, UUID moderate | These development dependencies serve the offline document tool. Use trusted source documents. The owner should review compatibility for a larger Mermaid update and the transitive UUID update before the next tool release. |

Run each scan beside its own committed lockfile. See [installation and test commands](WEB-VERIFICATION.md). The Docker recipe now traces the web image to the npm lock. A built and deployed image and a real dedicated-account regression run remain open.
