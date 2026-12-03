#!/usr/bin/env bash
# Run against the disposable, migrated CI fixture.
# A migration that needs a table another transaction is using must give up after five
# seconds, both applied statement by statement (as CI replays it) and in one transaction
# (as tools/supabase/apply-migrations.sh applies it), and must leave the schema as it was.
# Without its lock timeout it waits for the other transaction to end and then succeeds,
# which is what this fixture reports as a failure.
set -euo pipefail
: "${PGDATABASE:?Set PGDATABASE to the disposable test database}"
if [[ "$PGDATABASE" != fuelwell_test || "$PGHOST" != 127.0.0.1 ]]; then
  echo "This fixture requires the local fuelwell_test database." >&2
  exit 1
fi
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
work_dir=$(mktemp -d)
psql_test() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
stop_blocker() {
  psql_test -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = 'migration-lock-fixture'" >/dev/null
}
trap 'stop_blocker || true; rm -rf -- "$work_dir"' EXIT
constraints() {
  psql_test -c "SELECT conrelid::regclass, conname, pg_get_constraintdef(oid) FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2"
}

# migration file : table an ordinary reader holds meanwhile
cases=(
  "supabase/migrations/20261203090100_coach_spend_survives_account_deletion.sql:auth.users"
)
for entry in "${cases[@]}"; do
  migration=${entry%%:*}
  table=${entry##*:}
  before=$(constraints)
  PGAPPNAME=migration-lock-fixture psql_test >/dev/null 2>&1 <<SQL &
BEGIN;
LOCK TABLE $table IN ACCESS SHARE MODE;
SELECT pg_sleep(20);
SQL
  blocker=$!
  until [[ $(psql_test -c "SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a USING (pid)
      WHERE a.application_name = 'migration-lock-fixture' AND l.relation = '$table'::regclass AND l.granted") == 1 ]]; do
    psql_test -c "SELECT pg_sleep(0.05)" >/dev/null
  done
  psql -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -f "$migration" >"$work_dir/plain" 2>&1 &
  plain=$!
  psql -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=verbose --single-transaction -f "$migration" >"$work_dir/single" 2>&1 &
  single=$!
  plain_status=0; single_status=0
  wait "$plain" || plain_status=$?
  wait "$single" || single_status=$?
  still_blocked=$(psql_test -c "SELECT count(*) FROM pg_stat_activity WHERE application_name = 'migration-lock-fixture'")
  stop_blocker
  wait "$blocker" 2>/dev/null || true
  for mode in plain single; do
    status_name=${mode}_status
    if [[ ${!status_name} == 0 ]] || ! grep -q '55P03' "$work_dir/$mode"; then
      echo "$migration ($mode) did not stop with a lock timeout while $table was in use:" >&2
      cat "$work_dir/$mode" >&2
      exit 1
    fi
  done
  [[ "$still_blocked" == 1 ]] || { echo "The reader on $table ended before the migration gave up; nothing was proved" >&2; exit 1; }
  [[ "$(constraints)" == "$before" ]] || { echo "$migration changed the schema although it timed out" >&2; exit 1; }
done
echo "Migrations give up on a busy table without changing the schema."
