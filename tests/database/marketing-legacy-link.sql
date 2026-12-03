-- Optional native schema compatibility. The archived native files commit their
-- own transaction, so they load into a throwaway copy of this database that is
-- dropped at the end; the checks run in a transaction that rolls back.
\set fixture_source_db :DBNAME
\c postgres
drop database if exists marketing_legacy_link_fixture;
create database marketing_legacy_link_fixture template :"fixture_source_db";
\c marketing_legacy_link_fixture
set fuelwell.allow_native_archive = 'on';
\ir ../../ios/supabase/archive/202605260001_phase7_founding100.sql
\ir ../../ios/supabase/archive/202605260002_phase7_account_linkage.sql
begin;
\ir ../../supabase/migrations/20261118093000_marketing_signup_capture.sql

\ir ../../supabase/migrations/20261120110100_legacy_account_commerce.sql

insert into auth.users (id, email, email_confirmed_at)
values ('11111111-1111-4111-8111-111111111111', 'owner@example.invalid', now());
insert into public.founders_100 (email) values ('owner@example.invalid'), ('other@example.invalid');
set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","email":"owner@example.invalid"}';

do $$
begin
  perform public.link_marketing_signup_to_user(auth.uid(), ' OWNER@example.invalid ');
  if (select count(*) from public.founders_100) <> 1 then
    raise exception 'native linked owner did not see exactly one Founders record';
  end if;
  begin
    perform public.link_marketing_signup_to_user(auth.uid(), 'other@example.invalid');
    raise exception 'account link accepted a different signed email';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$
begin
  if exists (select 1 from public.founders_100 where email = 'other@example.invalid' and auth_user_id is not null) then
    raise exception 'mismatched lead was relinked';
  end if;
end $$;

-- Unconfirmed and pending-change accounts cannot establish a new link.
update auth.users set email_change = 'new@example.invalid';
set local role authenticated;
do $$ begin
  begin
    perform public.link_marketing_signup_to_user(auth.uid(), 'owner@example.invalid');
    raise exception 'pending change was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update auth.users set email_change = '', email_confirmed_at = null;
set local role authenticated;
do $$ begin
  begin
    perform public.link_marketing_signup_to_user(auth.uid(), 'owner@example.invalid');
    raise exception 'unconfirmed email was accepted';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
update auth.users set email_confirmed_at = now();
insert into auth.users (id, email, email_confirmed_at)
  values ('22222222-2222-4222-8222-222222222222','prior@example.invalid',now());
update public.founders_100 set auth_user_id = '22222222-2222-4222-8222-222222222222' where email = 'owner@example.invalid';
set local role authenticated;
do $$ begin
  begin
    perform public.link_marketing_signup_to_user(auth.uid(), 'owner@example.invalid');
    raise exception 'reassigned another owner';
  exception when insufficient_privilege then null;
  end;
  if (public.reserve_founding100(auth.uid(),'owner@example.invalid')).position <> 1
    or (public.reserve_founding100(auth.uid(),'owner@example.invalid')).position <> 1 then
    raise exception 'unstable reservation';
  end if;
end $$;
reset role;
do $$ begin
  if exists(select from public.subscription_entitlements) then raise exception 'reservation activated entitlement'; end if;
end $$;
insert into auth.users (id,email,email_confirmed_at)
  select gen_random_uuid(), 'member' || n || '@example.invalid', now() from generate_series(2,100) n;
insert into public.founding100_reservations(user_id,email,position)
  select id,email,substring(email from '^member([0-9]+)')::integer from auth.users where email like 'member%';
set local role authenticated;
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","email":"prior@example.invalid"}';
do $$ begin
  begin
    perform public.reserve_founding100(auth.uid(),'prior@example.invalid');
    raise exception 'capacity exceeded' using errcode='23514';
  exception when raise_exception then
    if sqlerrm <> 'Founding 100 is sold out' then raise; end if;
  end;
end $$;
reset role;
set local role service_role;
set local request.jwt.claims = '{"role":"service_role"}';
select public.record_subscription_validation_event('11111111-1111-4111-8111-111111111111','stripe',
  'test-product','production','founding100Lifetime','test-customer','test-event') from generate_series(1,2);
reset role;
do $$ begin
  if (select count(*) from public.subscription_validation_events) <> 1 or
     (select count(*) from public.subscription_entitlements where is_active) <> 1 then
    raise exception 'grant was not idempotent and auditable';
  end if;
end $$;
rollback;
\c :fixture_source_db
drop database marketing_legacy_link_fixture;
