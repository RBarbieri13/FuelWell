#!/usr/bin/env bash
# The local CI fixture is migrated before this check.
# Yes and Cancel for one photo review card reach the database together. Whichever takes the
# account's revision row first decides; the other waits for it and is told what happened.
# Before commit_coach_photo_review the cancel could be recorded and the meal saved as well.
set -euo pipefail
[[ "${PGDATABASE:-}" == fuelwell_test && "${PGHOST:-}" == 127.0.0.1 ]] || exit 1
work_dir=$(mktemp -d)
trap 'rm -rf -- "$work_dir"' EXIT
db() { psql -XqAt -v ON_ERROR_STOP=1 "$@"; }
owner=0c600000-0000-4000-8000-00000000000a
conversation=0c610000-0000-4000-8000-000000000001
db -v owner="$owner" -v conversation="$conversation" >/dev/null <<'SQL'
INSERT INTO auth.users(id,email) VALUES(:'owner','photo-review-race@example.invalid');
INSERT INTO public.coach_conversations(id,user_id) VALUES(:'conversation',:'owner');
SQL
# answer <card number> <yes|cancel> <seconds to hold the transaction open>
answer() {
  local cancel=false; [[ $2 == cancel ]] && cancel=true
  # Read before the role switch: the service role cannot read the revision table itself.
  local revision; revision=$(db -c "SELECT revision FROM public.coach_action_revisions WHERE user_id='$owner'")
  db -v owner="$owner" -v conversation="$conversation" -v card="$1" -v cancel="$cancel" -v hold="$3" -v revision="$revision" <<'SQL'
BEGIN;
SELECT set_config('request.jwt.claims',jsonb_build_object('sub',:'owner','role','service_role')::text,true) \gset
SET LOCAL ROLE service_role;
SELECT public.commit_coach_photo_review(:'owner',:'conversation',('0c62000'||:'card'||'-0000-4000-8000-000000000001')::uuid,'log_meal','hash',
  'race-nonce-'||:'card',now()+interval '1 minute',('0c63000'||:'card'||'-0000-4000-8000-000000000001')::uuid,:'cancel'::boolean,
  :'revision',current_date,'UTC',
  CASE WHEN NOT :'cancel'::boolean THEN jsonb_build_object('persisted',true,'modelResult','{}'::jsonb,'mutations',jsonb_build_array(
    jsonb_build_object('kind','add_meal','meal',jsonb_build_object('id','0c64000'||:'card'||'-0000-4000-8000-000000000001','name','Plate',
      'loggedAt',now()::text,'mealType','lunch','items',jsonb_build_array(jsonb_build_object('id','0c65000'||:'card'||'-0000-4000-8000-000000000001',
        'name','Chicken','calories',248,'nutritionSource','photo_estimate','protein',46,'servings',1,'carbs',0,'fat',5)))))) END,
  NULL,NULL)->>'outcome';
SELECT pg_sleep(:'hold'::numeric);
COMMIT;
SQL
}
meals() { db -c "SELECT count(*) FROM public.meals WHERE user_id='$owner'"; }
cancels() { db -c "SELECT count(*) FROM public.coach_audit WHERE user_id='$owner' AND result_summary='cancelled-confirmation'"; }
# Runs <first> then <second> for one card, the second while the first still holds its transaction open.
race() {
  local card=$1 first=$2 second=$3
  PGAPPNAME="photo-review-race-$card" answer "$card" "$first" 1 > "$work_dir/first" &
  local first_pid=$!
  until [[ $(db -c "SELECT count(*) FROM pg_stat_activity WHERE application_name='photo-review-race-$card' AND state='active' AND query LIKE '%pg_sleep%'") == 1 ]]; do
    # A first answer that failed never reaches its sleep.
    kill -0 "$first_pid" 2>/dev/null || { wait "$first_pid"; echo "the first answer of card $card failed" >&2; exit 1; }
    db -c "SELECT pg_sleep(0.02)" >/dev/null
  done
  answer "$card" "$second" 0 > "$work_dir/second"
  wait "$first_pid"
  echo "$(sed '/^$/d' "$work_dir/first") $(sed '/^$/d' "$work_dir/second")"
}

# macOS bash 3.2 does not stop on a failed [[ ]] under set -e, so every check exits itself.
expect() { [[ "$3" == "$2" ]] || { echo "$1: expected '$2', got '$3'" >&2; exit 1; }; }

# Yes first: the meal is saved once and the Cancel is told so. No cancel is recorded.
expect "Yes then Cancel" "saved replayed" "$(race 1 yes cancel)"
expect "meals and cancels after Yes then Cancel" "1 0" "$(meals) $(cancels)"
# Cancel first: the cancel is recorded and the Yes saves nothing.
expect "Cancel then Yes" "cancelled used" "$(race 2 cancel yes)"
expect "meals and cancels after Cancel then Yes" "1 1" "$(meals) $(cancels)"
# Two Yes taps of one card: one save, and the other is given the same result.
expect "Yes then Yes" "saved replayed" "$(race 3 yes yes)"
expect "meals after Yes then Yes" "2" "$(meals)"
