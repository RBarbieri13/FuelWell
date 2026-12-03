# Founders signup

The public form submits to `POST /api/signup`. The route normalizes the email, validates the form and sends it to the server-only `capture_marketing_signup` database function. A general subscriber can join Founders later. The public page reads its registration count from `founders_claimed_count()`. Registration collects interest. A paid entitlement requires separate validation.

## Capture and welcome delivery

The capture transaction counts requests in UTC hour windows across app instances. The initial limits are 20 requests per caller and three per normalized address. Vercel and Fly deployments use their platform-supplied client address. Other deployments share a caller bucket. The database stores keyed hashes for these counters and prunes expired windows on subsequent traffic. A throttled form receives a retry interval. Repeated accepted requests get the same success response.

The transaction inserts the signup, Founders row and unique welcome job together. Only the request that created the Founders row attempts delivery. Use the deployment's approved sender in `FOUNDERS_EMAIL_FROM` with its Resend key. Reply-to and CC are opt-in. CC recipients receive the registrant's address. Obtain founder sign-off on the email snapshot and recipient configuration before sending a staging message.

Inspect `founders_welcome_deliveries` with an authorized operator account. The `accepted` state means Resend accepted the request. A missing configuration or provider error leaves a failed job. An interruption can leave a pending job. Reconcile failed and pending jobs with the provider delivery history before arranging a missed welcome. The provider request key is `founders-welcome/<job UUID>`. Repeating the public signup cannot send a second welcome.

## Legacy projects and verification

Apply the canonical migrations in order. Existing duplicates that share a normalized email or provider event identity need owner review before their uniqueness constraints can be installed. The forward migration `20261120110100_legacy_account_commerce.sql` hardens the optional Phase 7 functions where they already exist. Keep archived native SQL out of deployment runners.

Linking uses the current confirmed Supabase Auth email, rejects pending changes and preserves existing ownership. Alternate emails must finish the Auth email verification flow first. A reservation occupies one of 100 positions. It cannot create an entitlement. The trusted grant path expects an owner-configured server to validate the provider event. The ledger deduplicates provider, environment and event ID. Sandbox events remain in the ledger. Manual promotional grants require a separate approved policy.

The local SQL fixtures cover caller and recipient limits, independent concurrent registrations, conflicting owners, unverified or changing addresses, reservation capacity and grant idempotency. Route and email tests mock all providers. Before a hosted rollout, confirm the active schema and historical links and manual grants with authorized owners. Confirm sender, reply-to, CC, offer and campaign copy in the staging environment.
