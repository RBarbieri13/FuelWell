-- Public signup uses the publishable key. Keep contact details private and expose
-- a separate aggregate for the public Founders page.
create table if not exists public.signups (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  tier text not null default 'pro',
  billing_period text not null default 'monthly',
  source_page text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.founders_100 (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  tier text not null default 'pro',
  billing_period text not null default 'monthly',
  created_at timestamptz not null default now()
);

-- Fail on conflicting legacy identities rather than deleting or merging leads.
create unique index if not exists signups_capture_email_key
  on public.signups (lower(btrim(email)));
create unique index if not exists founders_100_capture_email_key
  on public.founders_100 (lower(btrim(email)));

alter table public.signups enable row level security;
alter table public.founders_100 enable row level security;

revoke all on public.signups, public.founders_100 from public, anon, authenticated;
grant insert (email, name, tier, billing_period, source_page) on public.signups to anon;
grant insert (email, name, tier, billing_period) on public.founders_100 to anon;
-- Preserve existing signed-in owner-read policies installed by Phase 7.
grant select on public.founders_100 to authenticated;
grant select, insert, update, delete on public.signups, public.founders_100 to service_role;

drop policy if exists marketing_capture_insert on public.signups;
create policy marketing_capture_insert on public.signups for insert to anon
  with check (source_page in ('signup', 'founders-100') and tier = 'pro' and billing_period = 'monthly');
drop policy if exists marketing_capture_insert on public.founders_100;
create policy marketing_capture_insert on public.founders_100 for insert to anon
  with check (tier = 'pro' and billing_period = 'monthly');

-- Existing projects can have older permissive policies. Constrain reads even
-- when another policy or inherited grant permits them.
drop policy if exists marketing_capture_private on public.signups;
create policy marketing_capture_private on public.signups as restrictive for select
  to anon, authenticated using (false);
drop policy if exists marketing_capture_private on public.founders_100;
create policy marketing_capture_private on public.founders_100 as restrictive for select
  to anon using (false);
drop policy if exists marketing_founders_owner on public.founders_100;
create policy marketing_founders_owner on public.founders_100 as restrictive for select
  to authenticated using (
    to_jsonb(founders_100) ->> 'auth_user_id' = (select auth.uid())::text
    or (nullif(auth.jwt() ->> 'email', '') is not null
        and lower(btrim(email)) = lower(btrim(auth.jwt() ->> 'email')))
  );

create or replace function public.founders_claimed_count() returns bigint
language sql stable security definer set search_path = ''
as $$ select count(*) from public.founders_100 $$;
revoke all on function public.founders_claimed_count() from public;
grant execute on function public.founders_claimed_count() to anon, authenticated;

-- Keep the optional Phase 7 native RPC's return shape and ledger writes, binding
-- email to the signed account before any marketing or reservation row is linked.
do $install$
begin
  if to_regprocedure('public.link_marketing_signup_to_user(uuid,text)') is not null then
    execute $create$
      create or replace function public.link_marketing_signup_to_user(target_user_id uuid, target_email text)
      returns table (user_id uuid, email text, source text, linked_at timestamptz, founding100_position integer)
      language plpgsql security definer set search_path = '' as $body$
      declare
        account_email text := nullif(lower(btrim(auth.jwt() ->> 'email')), '');
      begin
        if auth.uid() is null or auth.uid() is distinct from target_user_id or account_email is null
           or account_email is distinct from lower(btrim(target_email)) then
          raise exception 'The signed-in account must own the signup email' using errcode = '42501';
        end if;

        insert into public.marketing_signups (email, source, auth_user_id, linked_at, metadata)
        values (account_email, 'ios_account', target_user_id, now(), jsonb_build_object('link_source', 'ios_account'))
        on conflict (normalized_email) do update
          set auth_user_id = excluded.auth_user_id, linked_at = excluded.linked_at, updated_at = now();

        update public.founders_100 as f
          set auth_user_id = target_user_id, linked_at = now(), updated_at = now()
          where f.normalized_email = account_email;
        update public.founding100_reservations as r set email = account_email
          where r.user_id = target_user_id;

        return query
          select target_user_id, account_email, coalesce(ms.source, 'ios_account'), ms.linked_at, r.position
          from public.marketing_signups as ms
          left join public.founding100_reservations as r on r.user_id = target_user_id
          where ms.normalized_email = account_email
          limit 1;
      end
      $body$
    $create$;
    revoke all on function public.link_marketing_signup_to_user(uuid,text) from public, anon;
    grant execute on function public.link_marketing_signup_to_user(uuid,text) to authenticated;
  end if;
end
$install$;
