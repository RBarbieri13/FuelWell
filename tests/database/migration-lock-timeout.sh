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
restore=""
trap 'stop_blocker || true; for migration in $restore; do psql -X -q -f "$migration" >/dev/null 2>&1 || true; done; rm -rf -- "$work_dir"' EXIT
constraints() {
  psql_test -c "SELECT conrelid::regclass, conname, pg_get_constraintdef(oid) FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace ORDER BY 1, 2"
}

# table : lock another transaction holds meanwhile : migration files that need the table.
# ACCESS SHARE is an ordinary reader; ROW EXCLUSIVE is an ordinary writer, which is what
# stands in the way of creating a trigger.
cases=(
  "auth.users:ACCESS SHARE:supabase/migrations/20261203090100_coach_spend_survives_account_deletion.sql"
  "public.coach_usage_reservations:ROW EXCLUSIVE:supabase/migrations/20261203110000_coach_release_keeps_the_hold.sql supabase/migrations/20261203110100_unlink_detached_coach_holds.sql"
  "public.profiles:ROW EXCLUSIVE:supabase/migrations/20261203100100_goal_macro_energy_rule.sql"
  "public.goal_events:ROW EXCLUSIVE:supabase/migrations/20261203130000_goal_writes_through_the_server.sql"
  # A fourth field is a statement run first. These two files take no lock in their DO block
  # on a schema that is already migrated, so each case first puts back something the file has
  # to change: an older single-column key for 090200 to drop, and a missing owner key for
  # 100000 to add. Applying the file again afterwards, with nothing in the way, must bring
  # the schema back. On grocery_items 100000 only creates its trigger, after the DO block.
  "public.grocery_items:ROW EXCLUSIVE:supabase/migrations/20261203090200_drop_redundant_single_column_fks.sql supabase/migrations/20261203100000_owner_keys_for_remaining_references.sql:ALTER TABLE public.grocery_items ADD CONSTRAINT zz_lock_fixture_legacy FOREIGN KEY (grocery_list_id) REFERENCES public.grocery_lists(id) ON DELETE CASCADE"
  "public.meals:ROW EXCLUSIVE:supabase/migrations/20261203100000_owner_keys_for_remaining_references.sql:ALTER TABLE public.meals DROP CONSTRAINT meals_daily_log_owner_fk"
)
for entry in "${cases[@]}"; do
  IFS=: read -r table lock_mode migrations setup <<<"$entry"
  original=$(constraints)
  if [[ -n "$setup" ]]; then
    restore=$migrations
    psql_test -c "$setup"
  fi
  before=$(constraints)
  [[ -z "$setup" || "$before" != "$original" ]] || { echo "The setup for $table changed nothing; nothing would be proved" >&2; exit 1; }
  PGAPPNAME=migration-lock-fixture psql_test >/dev/null 2>&1 <<SQL &
BEGIN;
LOCK TABLE $table IN $lock_mode MODE;
SELECT pg_sleep(30);
SQL
  blocker=$!
  until [[ $(psql_test -c "SELECT count(*) FROM pg_locks l JOIN pg_stat_activity a USING (pid)
      WHERE a.application_name = 'migration-lock-fixture' AND l.relation = '$table'::regclass AND l.granted") == 1 ]]; do
    psql_test -c "SELECT pg_sleep(0.05)" >/dev/null
  done
  # One mode at a time: two sessions replacing the same function at once fail for a reason
  # of their own before either reaches the busy table.
  failed=""
  for mode in plain single; do
    attempts=()
    transaction_flag=""
    if [[ $mode == single ]]; then transaction_flag=--single-transaction; fi
    for migration in $migrations; do
      name=$(basename "$migration" .sql)
      psql -X -q -v ON_ERROR_STOP=1 -v VERBOSITY=verbose $transaction_flag -f "$migration" >"$work_dir/$name.$mode" 2>&1 &
      attempts+=("$!:$name.$mode")
    done
    for attempt in "${attempts[@]}"; do
      status=0
      wait "${attempt%%:*}" || status=$?
      if [[ $status == 0 ]] || ! grep -q '55P03' "$work_dir/${attempt##*:}"; then failed="$failed ${attempt##*:}"; fi
    done
  done
  still_blocked=$(psql_test -c "SELECT count(*) FROM pg_stat_activity WHERE application_name = 'migration-lock-fixture'")
  stop_blocker
  wait "$blocker" 2>/dev/null || true
  for attempt in $failed; do
    echo "${attempt%.*} (${attempt##*.}) did not stop with a lock timeout while $table was in use:" >&2
    cat "$work_dir/$attempt" >&2
  done
  [[ -z "$failed" ]] || exit 1
  [[ "$still_blocked" == 1 ]] || { echo "The lock on $table ended before the migrations gave up; nothing was proved" >&2; exit 1; }
  [[ "$(constraints)" == "$before" ]] || { echo "A migration changed the schema although it timed out" >&2; exit 1; }
  for migration in $restore; do psql_test -f "$migration" >/dev/null; done
  restore=""
  [[ "$(constraints)" == "$original" ]] || { echo "Applying $migrations with $table free did not undo the setup" >&2; exit 1; }
done
echo "Migrations give up on a busy table without changing the schema."
