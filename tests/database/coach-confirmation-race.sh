#!/usr/bin/env bash
# The local CI fixture is migrated before this check.
set -euo pipefail
[[ "${PGDATABASE:-}" == fuelwell_test && "${PGHOST:-}" == 127.0.0.1 ]]
work_dir=$(mktemp -d)
trap 'rm -rf -- "$work_dir"' EXIT
db() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
owner=00000000-0000-4000-8000-000000000091
conversation=00000000-0000-4000-8000-000000000092
meal=00000000-0000-4000-8000-000000000093
revision=$(db -v owner="$owner" -v conversation="$conversation" -v meal="$meal" <<'SQL'
INSERT INTO auth.users(id,email) VALUES(:'owner','race-check@example.invalid');
INSERT INTO public.coach_conversations(id,user_id) VALUES(:'conversation',:'owner');
INSERT INTO public.meals(id,user_id,name,meal_type) VALUES(:'meal',:'owner','Lunch','lunch');
SELECT revision FROM public.coach_action_revisions WHERE user_id=:'owner';
SQL
)
for index in 1 2; do
  db -v owner="$owner" -v conversation="$conversation" -v meal="$meal" -v revision="$revision" > "$work_dir/$index" <<'SQL' &
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.commit_coach_confirmation(:'owner',:'conversation','delete_meal','race-approval',
  now()+interval '1 minute',current_date,:'revision',jsonb_build_object('kind','remove_meal','mealId',:'meal'),NULL,false);
SELECT pg_sleep(0.15);
COMMIT;
SQL
  pids[$index]=$!
done
wait "${pids[1]}"
wait "${pids[2]}"
[[ $(cat "$work_dir/1" "$work_dir/2" | sed '/^$/d' | sort) == $'changed\nsaved' ]]
[[ $(db -v owner="$owner" -c "select count(*) from public.coach_audit where user_id='$owner' and result_summary='mutation-saved'") == 1 ]]
