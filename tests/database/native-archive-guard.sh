#!/bin/bash
# Run after the web migrations (the gate applies them first). Each archived
# native SQL file must refuse to run on the web chain and change nothing.
set -u
cd "$(dirname "$0")/../.."

snapshot() {
  psql -X -At -c "select 'relations', coalesce(string_agg(n.nspname||'.'||c.relname||':'||c.relkind::text, ',' order by n.nspname, c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public'
    union all select 'functions', coalesce(string_agg(p.oid::regprocedure::text, ',' order by p.oid::regprocedure::text), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    union all select 'columns', coalesce(string_agg(table_name||'.'||column_name, ',' order by table_name, column_name), '') from information_schema.columns where table_schema = 'public'"
}

before=$(snapshot) || exit 1
fail=0
for file in ios/supabase/archive/*.sql; do
  if out=$(psql -X -q -v ON_ERROR_STOP=1 -f "$file" 2>&1); then
    echo "FAIL $file applied on the web chain"; fail=1; continue
  fi
  case "$out" in
    *"ARCHIVED NATIVE SQL REFUSED"*) ;;
    *) echo "FAIL $file failed without the guard message: $out"; fail=1; continue ;;
  esac
  if [ "$(snapshot)" != "$before" ]; then
    echo "FAIL $file changed the public schema"; fail=1; continue
  fi
  echo "ok $file refused"
done
exit $fail
