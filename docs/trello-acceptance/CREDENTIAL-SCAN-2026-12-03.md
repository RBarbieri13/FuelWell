# Credential history scan, 2026-12-03 (GOV-01)

Tool: gitleaks 8.30.1 with its default rules, every value redacted in output. Run locally on this Mac. Nothing was rotated, rewritten or pushed.

## Commands

| Command | Result |
|---|---|
| `gitleaks git --redact=100 --log-opts="--all" --report-format json --report-path <scratch>/history.json --no-banner .` | 639 commits scanned, 27.46 MB, 3 findings, exit 1 |
| `gitleaks dir --redact=100 --report-format json --report-path <scratch>/worktree.json --no-banner .` | 212 MB scanned, 13 findings, exit 1 |

Scope: 130 refs (6 local branches, the lane branches and every fetched `origin/*` branch). 657 non-merge commits exist; gitleaks reported 639 scanned.

## History findings (3)

| # | Rule | File and line | Commit | In HEAD | Triage |
|---|---|---|---|---|---|
| 1 | jwt | `fly.toml:7` | `4cb04c5745`, 2026-04-07, reachable from 122 refs | no | **Real token, low privilege.** Decoded payload: issuer `supabase`, role `anon`, expiry 2036-03-21. The variable is `NEXT_PUBLIC_SUPABASE_ANON_KEY`. The commit is on 109 `origin/*` branches, so it is already public on GitHub. A Supabase anon key is shipped to every browser by design and is limited by row-level security. It is not a service-role key. |
| 2 | generic-api-key | `docs/ios-guide/APP-MAP.md:258` | `e1ea8f8fd0`, 2026-05-24 | no | False positive. The match is the prose `daily/weekly/monthly/yearly`. |
| 3 | generic-api-key | `docs/ios-guide/APP-MAP.md:237` | `20a7860467`, 2026-05-21 | no | False positive. Same prose, earlier revision. |

No service-role key, provider API key, private key, OAuth client secret, Resend key or Apple credential was found in any scanned revision.

## Working-tree findings (13)

All 13 are in `.next/` build output (`prerender-manifest.json`, `preview-props.json`, `server-reference-manifest.json`, `.previewinfo`, `.rscinfo` and their `standalone` copies). These are random keys Next.js generates on each build. `.next/` is not tracked by Git. No finding is in a tracked source file.

## What this scan does not cover

- Merge commits are scanned only through their parents' patches. 13 merge commits exist.
- The sealed board export under `docs/handoff-20261203/private/` is encrypted, so its contents were not inspected. It was not opened.
- GitHub-side copies: forks, pull-request refs not fetched here, Actions logs and artifacts, and Vercel or Fly build logs.
- Unreachable objects already pruned from this clone. `git fsck` shows 0 dangling commits.
- Default rules only. A credential in an unusual format could be missed.

## Decision for Robert

1. The anon key in `fly.toml` history is the only real token. Rotation is optional for an anon key. It is a reason to confirm that row-level security is on for every table before the hosted project is restored, since the repository is public. The local database gate proves that for the 33 migrations in this checkout, not for the hosted project.
2. Nothing found here blocks making the repository private.
