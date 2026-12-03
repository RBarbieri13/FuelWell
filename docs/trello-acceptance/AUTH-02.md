# AUTH-02 | Complete password recovery with a new-password form

- Commit: 88e3dc8149cca07a07fa23ac00e728f9769c717f
- Account mode: none (preview-enabled loopback build with synthetic Supabase values; mocked Supabase client in unit tests)

## Commands run
| Command | Result |
|---|---|
| `npx vitest run` on tests/unit/release/native-auth-bridge.test.ts, app-identity, preview-session, account-switch-isolation, authenticated-storage-routes, coach-preview-snapshot, coach-turn-provider-access | 7 files, 52 tests passed, including callback exchange to /app/update-password, expired exchange to recovery_failed, owner-bound savePassword |
| `FUELWELL_TEST_SUITE=preview npx playwright test tests/smoke.spec.ts --project=chromium -g 'recovery link'` with `npm run start:test` on port 3520, VERCEL_ENV=preview, FUELWELL_PREVIEW_MODE=1 | 1 passed (tests/smoke.spec.ts:203) |
| curl http://127.0.0.1:3521/app/update-password on a preview-enabled build with no session | 307 to /forgot-password |
| Read node_modules/next/dist/docs proxy.md and server-actions.md | proxy export and matcher follow the guide; the server action re-verifies the user, as the guide requires |

## Items
| ID | State | Evidence | Gap or unblocker |
|---|---|---|---|
| AUTH-02.01 | verified | src/app/app/update-password/page.tsx:5-8 route requires authenticated identity (recovered session from callback exchangeCodeForSession, src/app/(auth)/callback/route.ts:12) else redirects to /forgot-password; src/app/app/update-password/password-form.tsx:31 minLength 8, new-password autocomplete; src/app/app/update-password/actions.ts:6-10 server action checks type and length >= 8, binds to the expected owner, calls supabase.auth.updateUser; tests/unit/app-identity.test.ts:73-80 owner mismatch writes nothing, matching owner updates; passed; curl on a preview-enabled loopback server: /app/update-password with no session returned 307 to /forgot-password | The short-password branch (actions.ts:6) and the form have no test of their own. There is no confirm-password field. /app/update-password accepts any authenticated session, not only a recovered one. |
| AUTH-02.02 | verified | src/app/(auth)/callback/route.ts:8,18-19 return path goes through the validator; exchange failure redirects to /login?error=recovery_failed; src/app/(auth)/login/page.tsx:34-36,98 shows 'This password reset link could not be used.' with a 'Request a new reset link' link to /forgot-password; src/lib/supabase/middleware.ts:9-10 lets a signed-in user still see /login?error=recovery_failed; tests/unit/app-identity.test.ts:34-46 expired exchange goes to recovery_failed, retry routes are not redirected, passed; tests/smoke.spec.ts:203 'an incomplete recovery link offers a fresh reset request' ran with `-g 'recovery link'` on a preview-enabled loopback build, 1 passed | A reused link is only exercised as a mocked exchange error; a real provider response is not proven. |
| AUTH-02.03 | owner-blocked | src/app/(auth)/forgot-password/page.tsx:24 sends redirectTo = window.location.origin + /callback?next=/app/update-password; the repo has no supabase/config.toml or template file, so the redirect allow-list and email template exist only in the hosted project | Unblocker: Staging database and two test accounts. The hosted Supabase email template and allowed redirect URLs must be read in the staging project. |
| AUTH-02.04 | owner-blocked | Local pieces proven: callback exchange to /app/update-password (tests/unit/app-identity.test.ts:34-40), password save bound to the owner (:73-80), login with password (src/app/(auth)/login/page.tsx:48), all passed in `npx vitest run`; No local identity provider exists, so the request, email link, recovered session, logout and new-password login cannot run end to end here | Unblocker: Staging database and two test accounts. The full recovery journey needs a hosted auth service, a mailbox for a dedicated test account and a real session. |
| AUTH-02.05 | owner-blocked | Local half proven: expired exchange failure and the missing-code link both end on /login?error=recovery_failed with a fresh-request link (tests/unit/app-identity.test.ts:40-41, tests/smoke.spec.ts:203, both ran and passed); Old and reused link behavior and the no-real-prospect-email rule depend on the hosted provider and the recipient used, which are not available here | Unblocker: Staging database and two test accounts. Old and reused links need real tokens from a hosted provider, sent only to a dedicated test mailbox. |
| AUTH-02.06 | verified | docs/trello-acceptance/AUTH-02.md records commit 88e3dc8149cca07a07fa23ac00e728f9769c717f, account mode, commands with results, and the blocked checks |  |

## Skipped or blocked checks
- The hosted email template and allowed redirect URLs (AUTH-02.03) cannot be read locally; the repo has no supabase/config.toml or template.
- The full request, email, recovered session, new password, logout and new-password login journey (AUTH-02.04) needs a hosted auth service and a test mailbox.
- Old and reused real links (AUTH-02.05) were only exercised as a mocked exchange error and a missing-code link.
- The short-password branch and the form have no test of their own; no confirm-password field; the page accepts any authenticated session (noted, not marked a gap).
