-- Read-only audit of account links made before link_marketing_signup_to_user checked the
-- signed-in account's verified email (20261120110100_legacy_account_commerce.sql).
-- Applies to installations that have the native marketing_signups and founders_100
-- linkage columns. It lists every linked row whose account has no verified email equal
-- to the row's email; compare case-insensitively and ignore surrounding spaces.
-- Rows are findings to review, not proof of misuse: an account that changed its email
-- after linking also appears. Run with a role that can read auth.users. No data is changed.
-- "relation does not exist" means the installation has no such tables: the audit does not
-- apply and there is nothing to review. The output holds email addresses: write it to a
-- private file, never to a ticket, a chat or the repository.
select 'marketing_signups' as linked_table, s.id::text as row_id, s.email as linked_row_email,
       s.auth_user_id, u.email as account_email, u.email_confirmed_at is not null as account_email_verified,
       s.linked_at
  from public.marketing_signups s
  join auth.users u on u.id = s.auth_user_id
  where u.email_confirmed_at is null or lower(btrim(u.email)) is distinct from lower(btrim(s.email))
union all
select 'founders_100', f.id::text, f.email, f.auth_user_id, u.email, u.email_confirmed_at is not null, f.linked_at
  from public.founders_100 f
  join auth.users u on u.id = f.auth_user_id
  where u.email_confirmed_at is null or lower(btrim(u.email)) is distinct from lower(btrim(f.email))
order by linked_table, row_id;
