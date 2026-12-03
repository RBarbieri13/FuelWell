# SEC-10 | Restrict preview host matching to exact approved hosts

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (unit tests and unauthenticated curl on loopback builds)

## Commands run
| Command | Result |
|---|---|
| `npx vitest run tests/unit/preview-session.test.ts` (inside the 7-file run) | 5 tests passed |
| Scratch node run of a pasted copy of the isPreviewHost body over 50 host strings and the environment combinations (/private/tmp/fw-lane-2/ps-out.txt) | only localhost, 127.0.0.1 and [::1], with an optional port up to 65535, match in development or test; nothing matches in production or on VERCEL_ENV=production; on VERCEL_ENV=preview only true, 1, yes, on (any case) enable it |
| `npm run start:test` on port 3520 (production mode, no VERCEL_ENV, no flag), curl /app/dashboard with Host localhost:3520, 127.0.0.1:3520, evil.localhost:3520, localhost.evil.com | all four returned 307 to /login (shows deployed preview is off without configuration; lookalike proof is in the unit test and scratch run) |
| grep for isPreviewHost, FUELWELL_PREVIEW, get('host'), x-forwarded, location.host and hostname across src | every server host decision goes through isPreviewHost; no client code picks a mode from the host; src/lib/launch-preflight.ts:64 repeats the flag test with the same values |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| SEC-10.01 | verified | src/lib/preview-session.ts:24-33 isPreviewHost: false on VERCEL_ENV=production; on VERCEL_ENV=preview only the server-side FUELWELL_PREVIEW_MODE flag decides; otherwise only NODE_ENV development or test and the anchored regex ^(localhost/127.0.0.1/[::1])(:port)?$ with port <= 65535; `npx vitest run tests/unit/preview-session.test.ts` 5 tests passed (lookalikes, 127.0.0.10, port 65536, empty port, NEXT_PUBLIC flag ignored); Scratch run of the same function over 50 host strings (/private/tmp/fw-lane-2/ps-out.txt): only localhost, 127.0.0.1, [::1] with optional port matched; localhost., userinfo @, trailing newline, spaces, 0:0:0:0:0:0:0:1, a.localhost and suffix or prefix forms were all rejected | localhost:0 is accepted (not a real port; harmless). Searched src for host readers: server-side only src/lib/app-identity.ts:14, src/lib/supabase/middleware.ts:11, src/app/app/launch-preflight/page.tsx:71 and src/app/app/coach/attachments/page.tsx:58, all via isPreviewHost. Client code reads location.origin only to build auth redirect URLs (signup:95, forgot-password:24, oauth-buttons:50) and never decides a mode from the host. src/lib/launch-preflight.ts:64 repeats the flag test with the same value list. The scratch host run used a pasted copy of the function. |
| SEC-10.02 | verified | src/lib/app-identity.ts:11-14 returns three distinct modes and checks the verified user before the host; the preview user is the constant SAMPLE_USER (src/lib/preview-session.ts:3) and never carries a Supabase client; tests/unit/app-identity.test.ts:22-25 and 67-71 passed (authenticated beats preview; identity failure stays closed); src/components/auth/preview-identity.tsx:15-18 useSessionOwner returns null for preview scope |  |
| SEC-10.03 | verified | tests/unit/preview-session.test.ts:25-36 localhost, 127.0.0.1, [::1], LOCALHOST:65535 match; passed; tests/unit/preview-session.test.ts:53-66 [::1]:3000 matches locally; passed; Scratch run /private/tmp/fw-lane-2/ps-out.txt for NODE_ENV development and test |  |
| SEC-10.04 | verified | tests/unit/preview-session.test.ts:33-35 localhost.example, 127.0.0.10, localhost:65536, localhost: rejected; :65 not-localhost.example rejected; passed; Scratch run rejected evil-localhost, xlocalhost, localhostx, 127.0.0.1.evil.com, localhost@evil.com, localhost.evil.com, a.localhost, comma-joined hosts; Scratch run is a copy of the isPreviewHost body (src/lib/preview-session.ts:15-33 pasted into /private/tmp/fw-lane-2/ps.mts), not the imported function; the repo test above runs the real function |  |
| SEC-10.05 | verified | tests/unit/preview-session.test.ts:9-16 no preview from deployed hostnames without the flag; :18-23 and :53-60 preview only with VERCEL_ENV=preview plus server flag, NEXT_PUBLIC flag ignored; :42-51 production never; passed; Curl against a production-mode loopback build (no VERCEL_ENV, no flag): Host localhost:3520 and 127.0.0.1:3520 on /app/dashboard returned 307 to /login; Scratch run: FUELWELL_PREVIEW_MODE values y, enabled, 0, false do not enable; true, 1, yes, on do |  |
| SEC-10.06 | verified | src/lib/supabase/middleware.ts:47-55 sends a signed-out request to an /app route on a non-preview host to /login; curl on a production-mode build returned 307 to /login?redirect=%2Fapp%2Fdashboard; Every data API reads the verified Supabase user (curl on a preview-enabled build: mutations 401 without a session); src/lib/request-owner.ts:5-9 binds writes to the verified owner; tests/unit/app-identity.test.ts:82-89 passed (409 on changed owner, no row access) | Authenticated behavior against a real hosted user was not exercised. |
| SEC-10.07 | verified | docs/trello-acceptance/SEC-10.md records commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, commands with results, and the blocked checks |  |

## Skipped or blocked checks
- Real authenticated routes against a hosted user were not exercised.
- localhost:0 is accepted by the port check; it is not a real port and was left as a note.
- W's .next build contains synthetic Supabase values; rebuild before any other use.
