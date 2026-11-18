# Founders signup

The public form submits to `POST /api/signup`. It records a normalized email in `public.signups` and records Founders interest in `public.founders_100`. Repeated requests return the same public success response. A general subscriber can join Founders later. Only the request that first inserts the Founders row attempts the welcome email. Provider errors leave the signup intact. An operator must arrange any missed welcome separately.

The public page gets its total from `public.founders_claimed_count()`. The function exposes one number. When the count is unavailable, the page omits the availability estimate. The counter reports registrations, and the signup endpoint collects interest. It does not reserve a paid subscription or enforce an enrollment cap.

Migration `20261118093000_marketing_signup_capture.sql` provisions both tables in a clean project and retains existing rows in a project using the restored site's schema. Before applying to a hosted project, compare its columns and current grants with the migration. Existing case- or whitespace-equivalent emails will prevent the unique index from being created. Review such records with the owner. The migration performs no row cleanup. Deploy the migration before the application to preserve the public counter during rollout.

Projects that installed the older Phase 7 native account-linking function receive an additional identity check on the marketing lead write. The signed user and email must match the proposed link. If the optional native SQL is installed later, rerun this migration to install that guard.

The database acceptance check in `tests/database/marketing-signup.sql` runs against an empty, disposable database after the Supabase fixture and migrations. It inserts fictitious addresses inside a rolled-back transaction. No email provider is involved.
