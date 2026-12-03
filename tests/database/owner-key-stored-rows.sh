#!/usr/bin/env bash
# Run against the disposable, migrated CI fixture.
# 20261203100000 drops the single-column key of four references and relies on the owner key
# that replaces each. A row stored before it that points at another user's parent satisfies
# the old key and breaks the new one, so the file must refuse to apply over such a row,
# naming the table and a count and nothing else, and must change nothing. Once the rows are
# repaired it applies and leaves the four owner keys validated, on an upgraded database and
# on a fresh one alike.
#
# The refusal has to be seen from outside: psql applies the file statement by statement
# (as CI replays it) and in one transaction (as tools/supabase/apply-migrations.sh does).
# A fixture that includes the file inside its own transaction could only show "nothing
# changed" by rolling back itself. So this replays the migrations before 20261203100000
# into a second database, which is dropped afterwards.
set -euo pipefail
: "${PGDATABASE:?Set PGDATABASE to the disposable test database}"
if [[ "$PGDATABASE" != fuelwell_test || "$PGHOST" != 127.0.0.1 ]]; then
  echo "This fixture requires the local fuelwell_test database." >&2
  exit 1
fi
cd "$(dirname "${BASH_SOURCE[0]}")/../.."
file=supabase/migrations/20261203100000_owner_keys_for_remaining_references.sql
copy=owner_key_stored_rows_copy
work_dir=$(mktemp -d)
trap 'psql -X -q -d postgres -c "DROP DATABASE IF EXISTS $copy" >/dev/null 2>&1 || true; rm -rf -- "$work_dir"' EXIT
fresh() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
upgraded() { psql -XqAt -v ON_ERROR_STOP=1 -d "$copy" "$@"; }
fail() { echo "$1" >&2; exit 1; }

schema='SELECT conrelid::regclass::text, conname, pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace = $$public$$::regnamespace
  UNION ALL SELECT $$index$$, indexname, indexdef FROM pg_indexes WHERE schemaname = $$public$$
  UNION ALL SELECT tgrelid::regclass::text, tgname, pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal
  UNION ALL SELECT $$function$$, p.oid::regprocedure::text, md5(p.prosrc) || coalesce(p.proacl::text, $$$$) || coalesce(p.proconfig::text, $$$$)
    FROM pg_proc p WHERE p.pronamespace = $$public$$::regnamespace
  ORDER BY 1, 2, 3'
rows='SELECT md5(coalesce(string_agg(r, $$,$$ ORDER BY r), $$$$)) FROM (
  SELECT m::text FROM public.meals m UNION ALL SELECT e::text FROM public.goal_events e
  UNION ALL SELECT c::text FROM public.daily_goal_contexts c UNION ALL SELECT s::text FROM public.integration_daily_summaries s
  UNION ALL SELECT g::text FROM public.grocery_items g) stored(r)'
owner_keys="('meals_daily_log_owner_fk','goal_events_goal_plan_owner_fk','daily_goal_contexts_goal_plan_owner_fk','integration_daily_summaries_account_owner_fk')"
validated="SELECT count(*) FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND conname IN $owner_keys AND convalidated"
single_keys="SELECT count(*) FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND contype = 'f' AND cardinality(conkey) = 1
  AND (conrelid::regclass::text, confrelid::regclass::text) IN (('meals','daily_logs'), ('goal_events','goal_plans'),
    ('daily_goal_contexts','goal_plans'), ('integration_daily_summaries','connected_accounts'))"

# A fresh replay, which is this database: no stored row, so the keys are validated at once.
[[ $(fresh -c "$validated") == 4 ]] || fail "A fresh replay does not leave the four owner keys validated"

# The schema as it was before the file. The roles belong to the cluster and exist already.
PGOPTIONS='-c client_min_messages=warning' psql -X -q -v ON_ERROR_STOP=1 -d postgres -c "DROP DATABASE IF EXISTS $copy" -c "CREATE DATABASE $copy"
grep -v '^CREATE ROLE ' tests/database/supabase-fixture.sql | upgraded >/dev/null
later=()
for migration in supabase/migrations/*.sql; do
  if [[ "$(basename "$migration")" < "$(basename "$file")" ]]; then
    upgraded -f "$migration" >/dev/null 2>&1 || fail "$migration did not apply to the second database"
  elif [[ "$migration" != "$file" ]]; then later+=("$migration"); fi
done
[[ $(upgraded -c "$single_keys") == 4 && $(upgraded -c "SELECT count(*) FROM pg_constraint WHERE conname IN $owner_keys") == 0 ]] \
  || fail "The older schema was not built; nothing below would be proved"

# User A's rows under user B's parents, which the single-column keys accept. The grocery
# item names B's private recipe: that reference keeps its key and is not part of the gate,
# because a recipe that was shared when the item was written and made private later looks
# the same.
upgraded >/dev/null <<'SQL'
INSERT INTO auth.users(id,email) VALUES
  ('a0000000-0000-4000-8000-0000000000a5','stored-a@example.invalid'), ('b0000000-0000-4000-8000-0000000000b5','stored-b@example.invalid');
INSERT INTO public.daily_logs(id,user_id,log_date) VALUES ('bb000000-0000-4000-8000-0000000000b5','b0000000-0000-4000-8000-0000000000b5','2026-01-01');
INSERT INTO public.goal_plans(id,user_id,primary_goal) VALUES ('bc000000-0000-4000-8000-0000000000b5','b0000000-0000-4000-8000-0000000000b5','maintain');
INSERT INTO public.connected_accounts(id,user_id,provider) VALUES ('bd000000-0000-4000-8000-0000000000b5','b0000000-0000-4000-8000-0000000000b5','garmin');
INSERT INTO public.recipes(id,user_id,name) VALUES ('ba000000-0000-4000-8000-0000000000b5','b0000000-0000-4000-8000-0000000000b5','B private recipe');
INSERT INTO public.grocery_lists(id,user_id) VALUES ('a4000000-0000-4000-8000-0000000000a5','a0000000-0000-4000-8000-0000000000a5');
INSERT INTO public.meals(id,user_id,daily_log_id,meal_type,name) VALUES
  ('a9000000-0000-4000-8000-0000000000a5','a0000000-0000-4000-8000-0000000000a5','bb000000-0000-4000-8000-0000000000b5','lunch','forged'),
  ('a9000000-0000-4000-8000-0000000000a6','a0000000-0000-4000-8000-0000000000a5','bb000000-0000-4000-8000-0000000000b5','dinner','forged');
INSERT INTO public.goal_events(id,user_id,goal_plan_id,event_type) VALUES
  ('ae000000-0000-4000-8000-0000000000a5','a0000000-0000-4000-8000-0000000000a5','bc000000-0000-4000-8000-0000000000b5','updated');
INSERT INTO public.daily_goal_contexts(id,user_id,goal_plan_id,context_date,targets_jsonb,totals_jsonb,remaining_jsonb) VALUES
  ('af000000-0000-4000-8000-0000000000a5','a0000000-0000-4000-8000-0000000000a5','bc000000-0000-4000-8000-0000000000b5','2026-01-01','{}','{}','{}');
INSERT INTO public.integration_daily_summaries(id,user_id,connected_account_id,provider,summary_date) VALUES
  ('a1100000-0000-4000-8000-0000000000a5','a0000000-0000-4000-8000-0000000000a5','bd000000-0000-4000-8000-0000000000b5','garmin','2026-01-01');
INSERT INTO public.grocery_items(id,user_id,grocery_list_id,name,source_recipe_id) VALUES
  ('a5000000-0000-4000-8000-0000000000a5','a0000000-0000-4000-8000-0000000000a5','a4000000-0000-4000-8000-0000000000a5','flour','ba000000-0000-4000-8000-0000000000b5');
SQL

# expect_refusal <label> <table.column: count that must be named>... ; an argument starting with ! must not be named.
expect_refusal() {
  local label=$1 mode flag status expected before_schema before_rows; shift
  before_schema=$(upgraded -c "$schema"); before_rows=$(upgraded -c "$rows")
  for mode in plain single; do
    flag=""; if [[ $mode == single ]]; then flag=--single-transaction; fi
    status=0
    psql -X -q -v ON_ERROR_STOP=1 -d "$copy" $flag -f "$file" >"$work_dir/out" 2>&1 || status=$?
    [[ $status != 0 ]] || fail "$label ($mode): the file applied over stored cross-owner rows"
    for expected in "$@"; do
      if [[ $expected == !* ]]; then
        ! grep -qF -- "${expected#!}" "$work_dir/out" || { cat "$work_dir/out" >&2; fail "$label ($mode): the refusal names ${expected#!}, which has no such row"; }
      else
        grep -qF -- "$expected" "$work_dir/out" || { cat "$work_dir/out" >&2; fail "$label ($mode): the refusal does not say '$expected'"; }
      fi
    done
    ! grep -qE '[0-9a-f]{8}-[0-9a-f]{4}-' "$work_dir/out" || { cat "$work_dir/out" >&2; fail "$label ($mode): the refusal prints a row or user id"; }
    [[ $(upgraded -c "$schema") == "$before_schema" ]] || fail "$label ($mode): the refused file changed the schema"
    [[ $(upgraded -c "$rows") == "$before_rows" ]] || fail "$label ($mode): the refused file changed stored rows"
  done
}
expect_refusal "four references forged" "meals.daily_log_id: 2" "goal_events.goal_plan_id: 1" \
  "daily_goal_contexts.goal_plan_id: 1" "integration_daily_summaries.connected_account_id: 1" "!grocery_items"

# Each reference is a gate of its own: with the first three repaired the last one still stops it.
upgraded >/dev/null <<'SQL'
UPDATE public.meals SET daily_log_id = NULL WHERE user_id = 'a0000000-0000-4000-8000-0000000000a5';
UPDATE public.goal_events SET goal_plan_id = NULL WHERE user_id = 'a0000000-0000-4000-8000-0000000000a5';
UPDATE public.daily_goal_contexts SET goal_plan_id = NULL WHERE user_id = 'a0000000-0000-4000-8000-0000000000a5';
SQL
expect_refusal "one reference forged" "integration_daily_summaries.connected_account_id: 1" "!meals" "!goal_events" "!daily_goal_contexts"

# Repaired: the file applies, as do the files after it, and the result is the fresh schema.
upgraded -c "UPDATE public.integration_daily_summaries SET connected_account_id = NULL WHERE user_id = 'a0000000-0000-4000-8000-0000000000a5'" >/dev/null
before_rows=$(upgraded -c "$rows")
psql -X -q -v ON_ERROR_STOP=1 -d "$copy" --single-transaction -f "$file" >"$work_dir/out" 2>&1 || { cat "$work_dir/out" >&2; fail "The file did not apply once the rows were repaired"; }
[[ $(upgraded -c "$validated") == 4 ]] || fail "The upgrade does not leave the four owner keys validated"
[[ $(upgraded -c "$single_keys") == 0 ]] || fail "The upgrade kept a single-column key"
[[ $(upgraded -c "$rows") == "$before_rows" ]] || fail "The upgrade changed stored rows"
for migration in "${later[@]}"; do upgraded -f "$migration" >/dev/null 2>&1 || fail "$migration did not apply after the upgrade"; done
psql -X -q -v ON_ERROR_STOP=1 -d "$copy" -f "$file" >/dev/null 2>&1 || fail "A second apply failed"
diff <(fresh -c "$schema") <(upgraded -c "$schema") >"$work_dir/diff" || { cat "$work_dir/diff" >&2; fail "The upgraded schema differs from a fresh replay"; }
echo "Stored cross-owner rows stop the owner-key migration; repaired, it validates the keys."
