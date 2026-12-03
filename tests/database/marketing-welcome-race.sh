#!/usr/bin/env bash
set -euo pipefail
[[ "${PGDATABASE:-}" == fuelwell_test && "${PGHOST:-}" == 127.0.0.1 ]]
results=$(mktemp -d)
trap 'rm -rf -- "$results"' EXIT
for attempt in 1 2; do
  psql -XqAt -v ON_ERROR_STOP=1 > "$results/$attempt" <<'SQL' &
begin;
set local role service_role;
select coalesce(public.capture_marketing_signup('race-founder@example.invalid','Race','founders-100',
  repeat('7',64),repeat('8',64))->>'delivery_id','duplicate');
select pg_sleep(0.15);
commit;
SQL
  pids[$attempt]=$!
done
wait "${pids[1]}"
wait "${pids[2]}"
test "$(cat "$results/1" "$results/2" | grep -cE '^duplicate$')" = 1
test "$(cat "$results/1" "$results/2" | grep -cE '^[a-f0-9-]{36}$')" = 1
