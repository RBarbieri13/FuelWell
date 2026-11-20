# FuelWell build dashboard

This separate Next.js app reads branch commits and optional phase-plan contents through the GitHub API. The project owner supplies a server-side installation token or fine-grained read-only token restricted to the selected repository’s contents. Authenticated dashboard viewers can see file names, commit summaries and the committed session digest. Review the digest before publishing an update.

## Local setup

Run `npm ci` and `npm run dev` in `tools/build-dashboard`, then visit localhost:4317. Configure the dashboard server environment before starting it.

| Variable | Owner and scope | Default and behavior |
| --- | --- | --- |
| `DASHBOARD_PASSWORD` | Dashboard owner, server secret | Unset denies access to every route. Set a unique password and serve hosted access over HTTPS. |
| `DASHBOARD_USER` | Dashboard owner, server | Defaults to `fuelwell`. |
| `GITHUB_TOKEN` | GitHub integration owner, server secret | Unset disables repository reads. Grant Contents read on the selected repository. Replace an expiring installation token through the integration’s existing renewal mechanism. |
| `FW_REPO_OWNER`, `FW_REPO_NAME`, `FW_REPO_BRANCH` | Project owner, server | Default to `RBarbieri13`, `FuelWell` and `main`. |
| `FW_PLAN_PATH` | Project owner, server | Optional repository-relative Markdown file on the watched branch. Use headings such as `### Phase 1 — Foundation`. Unset shows commit history without phase calculations. |

Hosted deployments use a separate Vercel project whose root is `tools/build-dashboard`. Pages render per authorized request. The GitHub data cache uses a 60-second interval. Deliberately review which staff may see the project before issuing credentials. Verify authorized and anonymous requests on the private integration once the repository owner approves its use.
