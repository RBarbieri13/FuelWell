#!/bin/bash
# Run after the web migrations (the gate applies them first). Each archived
# native SQL file must refuse to run on the web chain and change nothing, however
# psql is invoked: the guard's raise alone only stops psql under ON_ERROR_STOP.
set -u
cd "$(dirname "$0")/../.."
root=$PWD
tmp=$(mktemp -d)
source_db=$(psql -X -At -c 'select current_database()') || exit 1
copy_db=native_archive_guard_copy
trap 'psql -X -q -d postgres -c "drop database if exists $copy_db" >/dev/null 2>&1; rm -rf "$tmp"' EXIT

snapshot() {
  psql -X -At -c "select 'relations', coalesce(string_agg(n.nspname||'.'||c.relname||':'||c.relkind::text||':'||coalesce(c.relacl::text, ''), ',' order by n.nspname, c.relname), '') from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public'
    union all select 'functions', coalesce(string_agg(p.oid::regprocedure::text||':'||md5(p.prosrc)||':'||coalesce(p.proacl::text, ''), ',' order by p.oid::regprocedure::text), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    union all select 'columns', coalesce(string_agg(table_name||'.'||column_name||':'||data_type, ',' order by table_name, column_name), '') from information_schema.columns where table_schema = 'public'
    union all select 'policies', coalesce(string_agg(tablename||'.'||policyname||':'||coalesce(qual, '')||':'||coalesce(with_check, ''), ',' order by tablename, policyname), '') from pg_policies where schemaname = 'public'
    union all select 'triggers', coalesce(string_agg(tgrelid::regclass::text||'.'||tgname, ',' order by tgrelid::regclass::text, tgname), '') from pg_trigger where not tgisinternal
    union all select 'extensions', coalesce(string_agg(extname, ',' order by extname), '') from pg_extension"
}

# Tables and functions the file creates, and whether each exists in public now.
objects() {
  local names
  names=$(grep -oiE 'create (table if not exists|table|or replace function|function) [a-z0-9_]+' "$1" | awk '{print $NF}' | sort -u | paste -sd, -)
  psql -X -At -v names="$names" <<<"select coalesce(string_agg(name||'='||(to_regclass('public.'||name) is not null or exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = name))::text, ',' order by name), '') from unnest(string_to_array(:'names', ',')) as name;"
}

before=$(snapshot) || exit 1
fail=0
for file in ios/supabase/archive/*.sql; do
  existing=$(objects "$file") || exit 1
  case "$existing" in
    *=false*) ;;
    *) echo "FAIL $file creates nothing absent from the web chain, so this check cannot bite: $existing"; fail=1; continue ;;
  esac

  printf '\\i %s\nselect %s;\n' "$root/$file" "'MARKER_AFTER_INCLUDE'" >"$tmp/include.sql"
  printf 'begin;\n\\i %s\nselect %s;\ncommit;\n' "$root/$file" "'MARKER_AFTER_INCLUDE'" >"$tmp/include-in-transaction.sql"
  # An interactive paste (or a client that runs each statement and continues
  # past errors) sends the same statements, but the file's own ON_ERROR_STOP
  # cannot stop it; strip that line to feed that statement stream.
  grep -v '^\\set ON_ERROR_STOP' "$file" >"$tmp/continue.sql"
  # A common ~/.psqlrc sets ON_ERROR_ROLLBACK, which would roll back only the
  # refused guard and let the file's transaction commit everything after it.
  for mode in plain on_error_stop single_transaction stdin include include_in_transaction continue_past_errors continue_with_error_rollback; do
    case "$mode" in
      plain) out=$(psql -X -q -f "$file" 2>&1) ;;
      on_error_stop) out=$(psql -X -q -v ON_ERROR_STOP=1 -f "$file" 2>&1) ;;
      single_transaction) out=$(psql -X -q -1 -f "$file" 2>&1) ;;
      stdin) out=$(psql -X -q <"$file" 2>&1) ;;
      include) out=$(psql -X -q -f "$tmp/include.sql" 2>&1) ;;
      include_in_transaction) out=$(psql -X -q -f "$tmp/include-in-transaction.sql" 2>&1) ;;
      continue_past_errors) out=$(psql -X -q -v ON_ERROR_STOP=0 <"$tmp/continue.sql" 2>&1) ;;
      continue_with_error_rollback) out=$(psql -X -q -v ON_ERROR_STOP=0 -v ON_ERROR_ROLLBACK=on <"$tmp/continue.sql" 2>&1) ;;
    esac
    status=$?
    # psql does not treat a failed \i as an error of the including script, so
    # the caller's next statement is sent; the file's own open transaction must
    # be aborted by then, so that statement is refused too.
    if [ "$mode" = include ]; then
      case "$out" in
        *"current transaction is aborted"*) ;;
        *) echo "FAIL $file ($mode) the caller's next statement ran outside an aborted transaction: $out"; fail=1 ;;
      esac
    fi
    if [ "${mode#continue_}" = "$mode" ] && [ "$status" -eq 0 ]; then
      echo "FAIL $file ($mode) psql exited 0 on the web chain"; fail=1
    fi
    case "$out" in
      *"ARCHIVED NATIVE SQL REFUSED"*) ;;
      *) echo "FAIL $file ($mode) has no guard message: $out"; fail=1 ;;
    esac
    if [ "$mode" = include_in_transaction ]; then
      case "$out" in
        *MARKER_AFTER_INCLUDE*) echo "FAIL $file ($mode) let the including transaction continue"; fail=1 ;;
      esac
    fi
    if [ "$(objects "$file")" != "$existing" ]; then
      echo "FAIL $file ($mode) created a native object: $(objects "$file")"; fail=1
    fi
    if [ "$(snapshot)" != "$before" ]; then
      echo "FAIL $file ($mode) changed the database schema"; fail=1
      before=$(snapshot)
    fi
  done

  # The opt-out must still apply the file in full. The file commits its own
  # transaction, so the run goes into a throwaway copy of this database that is
  # dropped afterwards. Phase 2 redefines web tables such as profiles, so it
  # goes into a scratch schema; the Phase 7 files pin search_path = public in
  # their functions, so they load into public as marketing-legacy-link.sql does.
  case "$file" in
    *phase2*) target=native_archive_check; setup="create schema native_archive_check; set search_path = native_archive_check;" ;;
    *) target=public; setup="" ;;
  esac
  printf '%s\n' "$setup" "set fuelwell.allow_native_archive = 'on';" "\\i $root/$file" \
    "select 'created=' || count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = '$target' and c.relname = any(string_to_array('$(printf '%s' "$existing" | tr ',' '\n' | sed -n 's/=false$//p' | paste -sd, -)', ','));" >"$tmp/opt-in.sql"
  if ! out=$(psql -X -q -d postgres -c "drop database if exists $copy_db" -c "create database $copy_db template \"$source_db\"" 2>&1); then
    echo "FAIL could not copy the database for the opt-out run: $out"; fail=1
  elif ! out=$(psql -X -q -At -v ON_ERROR_STOP=1 -d "$copy_db" -f "$tmp/opt-in.sql" 2>&1); then
    echo "FAIL $file did not apply with the opt-out set: $out"; fail=1
  else
    case "$out" in
      *"created=0"*|*"REFUSED"*) echo "FAIL $file opt-out run created nothing: $out"; fail=1 ;;
      *created=*) ;;
      *) echo "FAIL $file opt-out run printed no count: $out"; fail=1 ;;
    esac
  fi
  psql -X -q -d postgres -c "drop database if exists $copy_db" >/dev/null 2>&1
  if [ "$(snapshot)" != "$before" ]; then
    echo "FAIL $file opt-out run changed this database instead of its copy"; fail=1
    before=$(snapshot)
  fi
  [ "$fail" -eq 0 ] && echo "ok $file refused in every psql mode and applies with the opt-out"
done
exit $fail
