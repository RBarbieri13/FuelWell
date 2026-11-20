-- Capture and throttle in one server-only transaction across all web instances.
create table public.marketing_signup_limits (
  scope_key text primary key,
  window_start timestamptz not null,
  attempts integer not null
);
create index marketing_signup_limits_window on public.marketing_signup_limits(window_start);

create table public.founders_welcome_deliveries (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null unique references public.founders_100(id) on delete cascade,
  state text not null default 'pending' check (state in ('pending', 'accepted', 'failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.marketing_signup_limits enable row level security;
alter table public.founders_welcome_deliveries enable row level security;
revoke all on public.marketing_signup_limits, public.founders_welcome_deliveries from public, anon, authenticated;
grant select, update on public.founders_welcome_deliveries to service_role;
-- The public aggregate continues to work. Only the API can accept signups.
revoke insert (email, name, tier, billing_period, source_page) on public.signups from anon, authenticated, public;
revoke insert (email, name, tier, billing_period) on public.founders_100 from anon, authenticated, public;
revoke insert on public.signups, public.founders_100 from anon, authenticated, public;
drop policy if exists marketing_capture_insert on public.signups;
drop policy if exists marketing_capture_insert on public.founders_100;

create function public.capture_marketing_signup(
  signup_email text, signup_name text, signup_source text, caller_hash text, recipient_hash text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  window_start_time timestamptz := date_trunc('hour', now());
  scope text;
  total integer;
  founder uuid;
  delivery uuid;
begin
  if caller_hash is null or recipient_hash is null
     or caller_hash !~ '^[a-f0-9]{64}$' or recipient_hash !~ '^[a-f0-9]{64}$'
     or signup_source is null or signup_source not in ('signup','founders-100') then
    raise exception 'Invalid capture parameters' using errcode = '22023';
  end if;
  -- Keep keys for at most one extra window while traffic is active. Updating the
  -- caller first bounds recipient-key creation when a caller reaches the limit.
  delete from public.marketing_signup_limits where window_start < window_start_time - interval '1 hour';
  foreach scope in array array['caller:' || caller_hash, 'recipient:' || recipient_hash] loop
    insert into public.marketing_signup_limits as limits(scope_key, window_start, attempts)
      values (scope, window_start_time, 1)
      on conflict(scope_key) do update set window_start = excluded.window_start,
        attempts = case when limits.window_start = excluded.window_start
          then least(limits.attempts + 1, 21) else 1 end
      returning attempts into total;
    if total > (case when starts_with(scope, 'caller:') then 20 else 3 end) then
      return jsonb_build_object('limited', true);
    end if;
  end loop;

  insert into public.signups(email, name, source_page)
    values (signup_email, signup_name, signup_source) on conflict do nothing;
  if signup_source = 'founders-100' then
    insert into public.founders_100(email, name) values (signup_email, signup_name)
      on conflict do nothing returning id into founder;
    if founder is not null then
      insert into public.founders_welcome_deliveries(founder_id) values (founder) returning id into delivery;
    end if;
  end if;
  return jsonb_build_object('limited', false, 'delivery_id', delivery);
end;
$$;
revoke all on function public.capture_marketing_signup(text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.capture_marketing_signup(text,text,text,text,text) to service_role;
