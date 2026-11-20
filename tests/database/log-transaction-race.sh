#!/usr/bin/env bash
set -euo pipefail
[[ "${PGDATABASE:-}" == fuelwell_test && "${PGHOST:-}" == 127.0.0.1 ]]
owner=$(psql -XqAt -c "INSERT INTO auth.users(id,email) VALUES(gen_random_uuid(),'concurrent-log@example.invalid') RETURNING id")
revision=$(psql -XqAt -v id="$owner" <<'SQL'
SELECT revision FROM public.coach_action_revisions WHERE user_id=:'id';
SQL
)
run_write() {
  psql -Xq -v ON_ERROR_STOP=1 -v id="$owner" -v revision="$revision" -v label="$1" <<'SQL'
BEGIN;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',:'id','role','authenticated')::text,true);
SELECT public.apply_log_change(:'id',current_date,'UTC','replace_grocery',
  jsonb_build_array(jsonb_build_object('id',gen_random_uuid(),'name',:'label','checked',false,'category','Pantry','notes','{}')),
  :'revision',gen_random_uuid());
SELECT pg_sleep(0.15);
COMMIT;
SQL
}
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
run_write oats > "$scratch/a" 2>&1 & first=$!
run_write rice > "$scratch/b" 2>&1 & second=$!
wins=0
if wait "$first"; then wins=$((wins+1)); fi
if wait "$second"; then wins=$((wins+1)); fi
test "$wins" = 1
grep -q "Saved data changed" "$scratch/a" "$scratch/b"
echo "Concurrent grocery replacements produced one commit and one conflict."
