-- Exercise the public marketing client contract with fictitious addresses.
begin;
set local role anon;

insert into public.signups (email, name, tier, billing_period, source_page)
values ('first@example.invalid', 'First', 'pro', 'monthly', 'founders-100');
insert into public.founders_100 (email, name, tier, billing_period)
values ('first@example.invalid', 'First', 'pro', 'monthly');

do $$
begin
  if public.founders_claimed_count() <> 1 then
    raise exception 'expected one founding member in the empty fixture';
  end if;
  begin
    insert into public.founders_100 (email, name, tier, billing_period)
      values (' FIRST@example.invalid ', 'Duplicate', 'pro', 'monthly');
    raise exception 'duplicate founding member accepted';
  exception when unique_violation then null;
  end;
  begin
    perform email from public.founders_100;
    raise exception 'public founders table read allowed';
  exception when insufficient_privilege then null;
  end;
  begin
    perform email from public.signups;
    raise exception 'public signup table read allowed';
  exception when insufficient_privilege then null;
  end;
end $$;

set local role authenticated;
do $$
begin
  if exists (select 1 from public.founders_100) then
    raise exception 'unrelated signed-in account could read a founder';
  end if;
end $$;
rollback;
