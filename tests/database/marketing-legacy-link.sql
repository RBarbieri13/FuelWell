-- Optional native schema compatibility, entirely within a disposable transaction.
begin;
\ir ../../ios/supabase/migrations/202605260001_phase7_founding100.sql
\ir ../../ios/supabase/migrations/202605260002_phase7_account_linkage.sql
\ir ../../supabase/migrations/20261118093000_marketing_signup_capture.sql

insert into auth.users (id, email)
values ('11111111-1111-4111-8111-111111111111', 'owner@example.invalid');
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
rollback;
