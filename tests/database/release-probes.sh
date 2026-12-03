#!/usr/bin/env bash
# Run only against the disposable CI fixture after migrations. Use separate
# connections to verify that another worker can read the first worker's result.
set -euo pipefail
probe_id="$(psql -XqAt -v ON_ERROR_STOP=1 <<'SQL'
set role service_role;
insert into public.release_probe_observations (deployment,provider,database_ok,provider_ok)
values ('fixture-private-release','anthropic',true,true) returning id;
SQL
)"
result="$(psql -XqAt -v ON_ERROR_STOP=1 -v probe_id="$probe_id" <<'SQL'
set role service_role;
update public.release_probe_observations set workflow_at = clock_timestamp() where id = :'probe_id';
select database_ok and provider_ok and workflow_at >= checked_at
from public.release_probe_observations where id = :'probe_id';
SQL
)"
[[ "$result" == t ]]
psql -Xq -v ON_ERROR_STOP=1 <<'SQL'
do $$
begin
  if exists (select 1 from unnest(array['anon','authenticated']) as r
    where has_table_privilege(r, 'public.release_probe_observations', 'select,insert,update,delete'))
  then raise exception 'A browser role has release-evidence privileges';
  end if;
end $$;
SQL
