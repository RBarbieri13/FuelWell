#!/bin/bash
# Usage: run-db-gate.sh <checkout> <port> [fixture ...]   (no fixtures = every file, as CI does)
set -u
CHECKOUT="$1"; PORT="$2"; shift 2
PG=/opt/homebrew/opt/postgresql@17/bin
D=$(mktemp -d /private/tmp/fw-pg17.XXXXXX)
export PATH="$PG:$PATH" LC_ALL=en_US.UTF-8
initdb -D "$D/data" -U postgres --auth=trust -E UTF8 >/dev/null || exit 90
pg_ctl -D "$D/data" -o "-p $PORT -k $D -c listen_addresses=127.0.0.1" -l "$D/server.log" -w start >/dev/null || exit 91
trap 'pg_ctl -D "$D/data" -m fast -w stop >/dev/null; rm -rf "$D"' EXIT
export PGHOST=127.0.0.1 PGPORT=$PORT PGUSER=postgres PGDATABASE=fuelwell_test PGPASSWORD=local_fixture
createdb fuelwell_test || exit 92
cd "$CHECKOUT" || exit 93
psql -X -q -v ON_ERROR_STOP=1 -f tests/database/supabase-fixture.sql >/dev/null || { echo "FAIL supabase-fixture.sql"; exit 1; }
n=0; for migration in supabase/migrations/*.sql; do psql -X -q -v ON_ERROR_STOP=1 -f "$migration" >/dev/null || { echo "FAIL migration $migration"; exit 1; }; n=$((n+1)); done
echo "server $(psql -X -Atc 'show server_version'); migrations applied: $n"
if [ $# -eq 0 ]; then set -- tests/database/*; fi
fail=0; pass=0
for fixture in "$@"; do
  case "$fixture" in
    */supabase-fixture.sql) continue ;;
    *.sql) if psql -X -q -v ON_ERROR_STOP=1 -f "$fixture" >"$D/out.log" 2>&1; then echo "PASS $fixture"; pass=$((pass+1)); else echo "FAIL $fixture"; tail -8 "$D/out.log"; fail=$((fail+1)); fi ;;
    *.sh) if bash "$fixture" >"$D/out.log" 2>&1; then echo "PASS $fixture"; pass=$((pass+1)); else echo "FAIL $fixture"; tail -8 "$D/out.log"; fail=$((fail+1)); fi ;;
  esac
done
echo "fixtures passed: $pass, failed: $fail"
exit $fail
