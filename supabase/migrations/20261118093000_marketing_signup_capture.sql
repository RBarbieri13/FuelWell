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
