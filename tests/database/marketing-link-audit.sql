-- tools/supabase/audit-marketing-links.sql must report a legacy link whose account email
-- does not match the linked row, report a link to an unverified account, report nothing
-- else, and run with read access only. The archived native files commit their own
-- transaction, so, like marketing-legacy-link.sql, it installs them into a throwaway copy
-- of this database that is dropped at the end, and the checks run in a transaction that
-- rolls back.
\set fixture_source_db :DBNAME
\c postgres
drop database if exists marketing_link_audit_fixture;
create database marketing_link_audit_fixture template :"fixture_source_db";
\c marketing_link_audit_fixture
set fuelwell.allow_native_archive = 'on';
\ir ../../ios/supabase/archive/202605260001_phase7_founding100.sql
\ir ../../ios/supabase/archive/202605260002_phase7_account_linkage.sql
begin;

insert into auth.users (id, email, email_confirmed_at) values
  ('a1111111-1111-4111-8111-111111111111', 'Correct@example.invalid', now()),
  ('a2222222-2222-4222-8222-222222222222', 'mismatch@example.invalid', now()),
  ('a3333333-3333-4333-8333-333333333333', 'unverified@example.invalid', null);
insert into public.marketing_signups (id, email, source, auth_user_id, linked_at) values
  ('b1111111-1111-4111-8111-111111111111', ' correct@EXAMPLE.invalid', 'signup', 'a1111111-1111-4111-8111-111111111111', now()),
  ('b2222222-2222-4222-8222-222222222222', 'victim@example.invalid', 'ios_account', 'a2222222-2222-4222-8222-222222222222', now()),
  ('b3333333-3333-4333-8333-333333333333', 'unverified@example.invalid', 'ios_account', 'a3333333-3333-4333-8333-333333333333', now()),
  ('b4444444-4444-4444-8444-444444444444', 'unlinked@example.invalid', 'signup', null, null);
insert into public.founders_100 (id, email, auth_user_id, linked_at) values
  ('c1111111-1111-4111-8111-111111111111', 'correct@example.invalid', 'a1111111-1111-4111-8111-111111111111', now()),
  ('c2222222-2222-4222-8222-222222222222', 'victim@example.invalid', 'a2222222-2222-4222-8222-222222222222', now()),
  ('c4444444-4444-4444-8444-444444444444', 'unlinked-founder@example.invalid', null, null);

-- Run as a role that can only read (and, like an operator, sees past row security), so any
-- write in the file would fail the fixture.
create role audit_reader_fixture nologin bypassrls;
grant usage on schema public, auth to audit_reader_fixture;
grant select on public.marketing_signups, public.founders_100, auth.users to audit_reader_fixture;
\set audit_sql `sed -e 's/;[[:space:]]*$//' tools/supabase/audit-marketing-links.sql`
set local role audit_reader_fixture;
select string_agg(linked_table || ':' || row_id, ',' order by linked_table, row_id) as finding_rows
  from (:audit_sql) as audit \gset
reset role;

select set_config('audit.rows', :'finding_rows', true) as unused \gset
do $$
begin
  if current_setting('audit.rows') <>
    'founders_100:c2222222-2222-4222-8222-222222222222,marketing_signups:b2222222-2222-4222-8222-222222222222,marketing_signups:b3333333-3333-4333-8333-333333333333'
    then raise exception 'Audit reported: %', current_setting('audit.rows'); end if;
end $$;
rollback;
\c :fixture_source_db
drop database marketing_link_audit_fixture;
