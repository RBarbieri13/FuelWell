-- Operator-submitted release checks. Each worker reads the same candidate-specific evidence.
create table if not exists public.release_probe_observations (
  id uuid primary key default gen_random_uuid(),
  deployment text not null,
  provider text not null check (provider in ('anthropic', 'vercel_ai_gateway')),
  checked_at timestamptz not null default clock_timestamp(),
  database_ok boolean not null,
  provider_ok boolean,
  failure_class text check (failure_class in ('missing_config', 'auth', 'billing_credit', 'permission_model', 'rate_limit', 'timeout', 'unavailable')),
  workflow_at timestamptz,
  check (provider_ok is null or database_ok),
  check (workflow_at is null or (database_ok and provider_ok is true and workflow_at >= checked_at))
);
create index if not exists release_probe_latest
  on public.release_probe_observations (deployment, provider, checked_at desc);
alter table public.release_probe_observations enable row level security;
revoke all on public.release_probe_observations from public, anon, authenticated;
grant select, insert, update (workflow_at) on public.release_probe_observations to service_role;
