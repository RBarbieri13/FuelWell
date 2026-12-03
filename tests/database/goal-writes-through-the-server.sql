-- Goal targets and their approval history are written by the server only
-- (20261203130000_goal_writes_through_the_server.sql). This fixture proves it against the
-- migrated schema:
--   1. a signed-in member is refused every write of goal_plans and goal_events, every change
--      of the five server-only profiles columns and every function that writes them, on
--      their OWN rows, and still reads those rows and writes every other profiles column;
--   2. another member and the public key are refused the same and read nothing;
--   3. service_role can call the three functions and cannot change, delete or forge a
--      goal_events row;
--   4. each write and its history row are one transaction, carry the stored state as
--      before_jsonb and the approval marker, are refused when the stored state moved, and a
--      confirmation is spent by its first use;
--   5. the Coach confirmation writes the same kind of row, and account deletion removes the
--      history with the account.
-- Rolls back with the fixture.
begin;
insert into auth.users(id,email) values
  ('d0000000-0000-4000-8000-00000000000a','goal-server-a@example.invalid'),
  ('d0000000-0000-4000-8000-00000000000b','goal-server-b@example.invalid');
insert into public.coach_conversations(id,user_id) values
  ('d6000000-0000-4000-8000-000000000001','d0000000-0000-4000-8000-00000000000a');
create temp table results(label text, outcome text);
grant all on results to anon, authenticated, service_role;
-- A hosted project gives service_role every table privilege by default and this local
-- stand-in gives it none, so the two tables the migration leaves to it get the hosted set.
-- goal_events is not in the list: the migration decides that one.
grant all on public.profiles, public.goal_plans to service_role;

-- Catalog: row-level security is on, the member's direct function is gone, and the
-- profiles column grants are exactly "everything but the five server-only columns".
do $$
declare
  server_only text[] := array['calorie_target','protein_target','carbs_target','fat_target','onboarding_complete'];
  bad text;
begin
  if exists(select from pg_class where oid in ('public.profiles'::regclass,'public.goal_plans'::regclass,'public.goal_events'::regclass)
      and not relrowsecurity) then raise exception 'row-level security is off on a goal table'; end if;
  if to_regprocedure('public.save_goal_with_history(uuid,jsonb,text,uuid)') is not null
    then raise exception 'the member-callable save_goal_with_history still exists'; end if;
  select string_agg(attname, ', ') into bad from pg_attribute
    where attrelid='public.profiles'::regclass and attnum>0 and not attisdropped
      and has_column_privilege('authenticated','public.profiles',attname,'UPDATE') = (attname = any(server_only));
  if bad is not null then raise exception 'profiles column grants for authenticated are wrong for: %', bad; end if;
  select string_agg(attname, ', ') into bad from pg_attribute
    where attrelid='public.profiles'::regclass and attnum>0 and not attisdropped
      and (has_column_privilege('authenticated','public.profiles',attname,'INSERT')
        or has_column_privilege('anon','public.profiles',attname,'UPDATE') or has_column_privilege('anon','public.profiles',attname,'INSERT'));
  if bad is not null then raise exception 'profiles columns writable where none should be: %', bad; end if;
  select string_agg(p.oid::regprocedure::text || ' for ' || r, ', ') into bad
    from pg_proc p cross join unnest(array['anon','authenticated']) r
    where p.pronamespace='public'::regnamespace
      and p.proname in ('goal_target_state','save_goal_with_history','save_profile_targets_with_history',
        'write_goal_plan_with_history','goal_plan_as_json','commit_coach_confirmation','commit_coach_confirmation_in_zone')
      and has_function_privilege(r, p.oid, 'EXECUTE');
  if bad is not null then raise exception 'a goal function is executable by a client role: %', bad; end if;
  select string_agg(p.oid::regprocedure::text, ', ') into bad from pg_proc p
    where p.pronamespace='public'::regnamespace and p.proname in ('write_goal_plan_with_history','goal_plan_as_json')
      and has_function_privilege('service_role', p.oid, 'EXECUTE');
  if bad is not null then raise exception 'an internal goal function is executable by service_role: %', bad; end if;
  select string_agg(p.oid::regprocedure::text, ', ') into bad from pg_proc p
    where p.pronamespace='public'::regnamespace
      and p.proname in ('goal_target_state','save_goal_with_history','save_profile_targets_with_history')
      and (not has_function_privilege('service_role', p.oid, 'EXECUTE') or not p.prosecdef
        or not coalesce(p.proconfig @> array['search_path=""'], false));
  if bad is not null then raise exception 'a server goal function is not a service-only definer with an empty search_path: %', bad; end if;
end $$;

-- The server's writes, as service_role. A starts as a new account: defaults, not onboarded.
set local role service_role;
do $$
declare
  a uuid := 'd0000000-0000-4000-8000-00000000000a';
  b uuid := 'd0000000-0000-4000-8000-00000000000b';
  state jsonb; event public.goal_events%rowtype; n int; code text; named text; plan_id uuid;
  plan jsonb := '{"id":"goal-default-1","primaryGoal":"lose","goalReason":"fixture","proteinStrategy":"standard","trainingPriority":"general","calorieFloor":1500,"calorieCeiling":2600,"macroTargets":{"calories":2200,"protein":160,"carbs":220,"fat":70},"adaptationPolicy":"conservative","status":"active"}';
begin
  state := public.goal_target_state(a);
  if state is distinct from '{"profile":{"calories":2000,"protein":150,"carbs":250,"fat":65},"onboardingComplete":false,"plan":null,"firstTargetWrite":true}'::jsonb
    then raise exception 'a new account does not read as a first target write: %', state; end if;
  if public.goal_target_state(gen_random_uuid()) is not null then raise exception 'an unknown account has a goal state'; end if;

  -- A call that changes nothing writes nothing and leaves the first write open.
  perform public.save_profile_targets_with_history(a, '{"calories":2000,"protein":150,"carbs":250,"fat":65}', state, false, false, 'fixture', gen_random_uuid());
  if exists(select from public.goal_events where user_id=a) or not (public.goal_target_state(a)->>'firstTargetWrite')::boolean
    then raise exception 'an unchanged save wrote history or closed the first write'; end if;

  -- First write, completing onboarding in the same transaction.
  perform public.save_profile_targets_with_history(a, '{"calories":2200,"protein":160,"carbs":220,"fat":70}', state, false, true,
    'fixture first', 'de000000-0000-4000-8000-000000000001');
  select * into strict event from public.goal_events where id='de000000-0000-4000-8000-000000000001';
  if event.user_id<>a or event.goal_plan_id is not null or event.approval is not null or event.before_jsonb is distinct from state
      or event.after_jsonb is distinct from '{"calories":2200,"protein":160,"carbs":220,"fat":70,"onboardingComplete":true}'::jsonb
    then raise exception 'the first target write is recorded wrongly: %', to_jsonb(event); end if;
  if (select row(calorie_target,protein_target,carbs_target,fat_target,onboarding_complete) from public.profiles where id=a)
      is distinct from row(2200,160,220,70,true) then raise exception 'the first target write is not stored'; end if;
  if (public.goal_target_state(a)->>'firstTargetWrite')::boolean then raise exception 'the first write stayed open after a target was written'; end if;

  -- The state the caller decided on is stale: refused with FWG01, nothing written.
  begin
    perform public.save_profile_targets_with_history(a, '{"calories":1300,"protein":160,"carbs":120,"fat":40}', state, false, false, 'stale', gen_random_uuid());
    raise exception 'a write decided on stale stored targets was accepted';
  exception when sqlstate 'FWG01' then null; end;
  begin
    perform public.save_goal_with_history(a, plan, state, false, 'stale', gen_random_uuid());
    raise exception 'a plan write decided on stale stored targets was accepted';
  exception when sqlstate 'FWG01' then null; end;
  if (select calorie_target from public.profiles where id=a)<>2200 or exists(select from public.goal_plans where user_id=a)
      or (select count(*) from public.goal_events where user_id=a)<>1 then raise exception 'a refused stale write left something behind'; end if;

  -- A confirmed change: marked, and its confirmation is spent.
  state := public.goal_target_state(a);
  perform public.save_profile_targets_with_history(a, '{"calories":1700,"protein":150,"carbs":170,"fat":55}', state, true, false,
    'fixture confirmed', 'de000000-0000-4000-8000-000000000002');
  select * into strict event from public.goal_events where id='de000000-0000-4000-8000-000000000002';
  if event.approval is distinct from 'user-confirmed' or event.before_jsonb is distinct from state
      or event.before_jsonb->'profile' is distinct from '{"calories":2200,"protein":160,"carbs":220,"fat":70}'::jsonb
      or event.after_jsonb is distinct from '{"calories":1700,"protein":150,"carbs":170,"fat":55}'::jsonb
    then raise exception 'the confirmed target write is recorded wrongly: %', to_jsonb(event); end if;
  -- The member goes back to the earlier targets, then the same confirmation is sent again
  -- with the state it was issued for: refused with FWG02, no second change, no second approval.
  perform public.save_profile_targets_with_history(a, '{"calories":2200,"protein":160,"carbs":220,"fat":70}', public.goal_target_state(a), false, false, 'fixture back', gen_random_uuid());
  if public.goal_target_state(a) is distinct from state then raise exception 'the account did not return to the confirmed-from state'; end if;
  begin
    perform public.save_profile_targets_with_history(a, '{"calories":1700,"protein":150,"carbs":170,"fat":55}', state, true, false,
      'fixture confirmed', 'de000000-0000-4000-8000-000000000002');
    raise exception 'a used confirmation changed the profile targets again';
  exception when sqlstate 'FWG02' then null; end;
  if (select calorie_target from public.profiles where id=a)<>2200
      or (select count(*) from public.goal_events where user_id=a and approval='user-confirmed')<>1
      or (select count(*) from public.goal_events where user_id=a)<>3 then raise exception 'a replayed confirmation wrote something'; end if;

  -- One transaction: when the history row cannot be written the targets do not change.
  perform public.save_profile_targets_with_history(b, '{"calories":2100,"protein":150,"carbs":250,"fat":65}', public.goal_target_state(b), false, false,
    'fixture b', 'de000000-0000-4000-8000-00000000000b');
  begin
    perform public.save_profile_targets_with_history(a, '{"calories":2250,"protein":160,"carbs":220,"fat":70}', public.goal_target_state(a), false, false,
      'fixture collide', 'de000000-0000-4000-8000-00000000000b');
    raise exception 'a target write survived a failed history write';
  exception when unique_violation then null; end;
  begin
    perform public.save_goal_with_history(a, plan, public.goal_target_state(a), false, null, gen_random_uuid());
    raise exception 'a plan write survived a failed history write';
  exception when not_null_violation then null; end;
  if (select calorie_target from public.profiles where id=a)<>2200 or exists(select from public.goal_plans where user_id=a)
    then raise exception 'a target change was kept without its history row'; end if;

  -- The limit CHECKs and the energy rule still judge writes made through the functions.
  foreach code in array array[
    'profiles_target_limits|{"calories":1199,"protein":150,"carbs":250,"fat":65}',
    'profiles_target_macro_energy|{"calories":1200,"protein":400,"carbs":800,"fat":250}'] loop
    begin
      perform public.save_profile_targets_with_history(a, split_part(code,'|',2)::jsonb, public.goal_target_state(a), false, false, 'fixture', gen_random_uuid());
      raise exception 'profile targets breaking % were stored through the function', split_part(code,'|',1);
    exception when check_violation then
      get stacked diagnostics named = constraint_name;
      if named <> split_part(code,'|',1) then raise; end if;
    end;
  end loop;
  foreach code in array array[
    'goal_plans_target_limits|{"calories":2200,"protein":401,"carbs":220,"fat":70}',
    'goal_plans_target_macro_energy|{"calories":2200,"protein":40,"carbs":40,"fat":20}'] loop
    begin
      perform public.save_goal_with_history(a, jsonb_set(plan,'{macroTargets}',split_part(code,'|',2)::jsonb), public.goal_target_state(a), false, 'fixture', gen_random_uuid());
      raise exception 'a plan breaking % was stored through the function', split_part(code,'|',1);
    exception when check_violation then
      get stacked diagnostics named = constraint_name;
      if named <> split_part(code,'|',1) then raise; end if;
    end;
  end loop;
  if (select count(*) from public.goal_events where user_id=a)<>3 then raise exception 'a refused write left history behind'; end if;

  -- A confirmed plan write: marked, before_jsonb is the stored state, the plan is in after_jsonb.
  state := public.goal_target_state(a);
  plan_id := public.save_goal_with_history(a, plan, state, true, 'fixture plan', 'de000000-0000-4000-8000-000000000003');
  select * into strict event from public.goal_events where id='de000000-0000-4000-8000-000000000003';
  if event.goal_plan_id<>plan_id or event.approval is distinct from 'user-confirmed' or event.before_jsonb is distinct from state
      or event.after_jsonb is distinct from plan or state->'plan' <> 'null'::jsonb
    then raise exception 'the confirmed plan write is recorded wrongly: %', to_jsonb(event); end if;
  begin
    perform public.save_goal_with_history(a, plan, public.goal_target_state(a), true, 'fixture plan', 'de000000-0000-4000-8000-000000000003');
    raise exception 'a used confirmation wrote the plan again';
  exception when sqlstate 'FWG02' then null; end;
  -- An unconfirmed retry with the same key and plan returns the first result and writes nothing.
  state := public.goal_target_state(a);
  if state->'plan'->>'id' is distinct from plan_id::text or (state->'plan'->'macroTargets'->>'calories')::int<>2200
    then raise exception 'the state does not carry the active plan: %', state; end if;
  plan := jsonb_set(jsonb_set(plan,'{macroTargets,calories}','2250'),'{id}',to_jsonb(plan_id::text));
  if public.save_goal_with_history(a, plan, state, false, 'fixture retry', 'de000000-0000-4000-8000-000000000004')<>plan_id
      or public.save_goal_with_history(a, plan, state, false, 'fixture retry', 'de000000-0000-4000-8000-000000000004')<>plan_id
    then raise exception 'a retried plan save did not return the plan'; end if;
  select * into strict event from public.goal_events where id='de000000-0000-4000-8000-000000000004';
  if event.approval is not null or event.before_jsonb->'plan'->'macroTargets' is distinct from '{"calories":2200,"protein":160,"carbs":220,"fat":70}'::jsonb
      or (select count(*) from public.goal_events where user_id=a)<>5
    then raise exception 'the unconfirmed plan write is recorded wrongly or twice: %', to_jsonb(event); end if;
  begin
    perform public.save_goal_with_history(b, plan, public.goal_target_state(b), false, 'fixture', 'de000000-0000-4000-8000-000000000004');
    raise exception 'another account reused a history key';
  exception when others then if sqlerrm<>'Retry changed' then raise; end if; end;
  -- The owner comes from the caller: a plan id that belongs to A cannot be written for B.
  begin
    perform public.save_goal_with_history(b, plan, public.goal_target_state(b), false, 'fixture', gen_random_uuid());
    raise exception 'B wrote a plan row that belongs to A';
  exception when others then if sqlerrm<>'Goal unavailable' then raise; end if; end;

  -- service_role itself cannot change, delete or forge a history row.
  n := 0;
  begin update public.goal_events set reason='forged' where user_id=a; raise exception 'SERVICE UPDATE ALLOWED';
  exception when insufficient_privilege then n:=n+1; end;
  begin delete from public.goal_events where user_id=a; raise exception 'SERVICE DELETE ALLOWED';
  exception when insufficient_privilege then n:=n+1; end;
  begin insert into public.goal_events(user_id,event_type,reason,approval) values(a,'updated','forged','user-confirmed'); raise exception 'SERVICE INSERT ALLOWED';
  exception when insufficient_privilege then n:=n+1; end;
  begin truncate public.goal_events; raise exception 'SERVICE TRUNCATE ALLOWED';
  exception when insufficient_privilege then n:=n+1; end;
  begin perform public.write_goal_plan_with_history(a, plan, 'forged', 'user-confirmed', gen_random_uuid(), '{}'); raise exception 'SERVICE HELPER ALLOWED';
  exception when insufficient_privilege then n:=n+1; end;
  if n<>5 then raise exception 'expected 5 service_role refusals, got %', n; end if;
end $$;
reset role;

-- The Coach confirmation writes the same kind of row.
do $$
declare
  a uuid := 'd0000000-0000-4000-8000-00000000000a';
  state jsonb := public.goal_target_state(a);
  plan jsonb := jsonb_set(state->'plan','{macroTargets,calories}','2300');
  event public.goal_events%rowtype;
begin
  if public.commit_coach_confirmation(a,'d6000000-0000-4000-8000-000000000001','update_goal_plan','goal-server-fixture',now()+interval '1 minute',
      current_date,(select revision from public.coach_action_revisions where user_id=a),
      jsonb_build_object('kind','set_goal_plan','plan',plan),null,false)<>'saved' then raise exception 'the Coach goal change was not saved'; end if;
  select * into strict event from public.goal_events where user_id=a and reason='Coach goal tool update';
  if event.approval is distinct from 'coach-confirmed' or event.before_jsonb is distinct from state
      or (event.before_jsonb->'plan'->'macroTargets'->>'calories')::int<>2250 or event.after_jsonb is distinct from plan
      or (select (macro_targets->>'calories')::int from public.goal_plans where id=event.goal_plan_id)<>2300
    then raise exception 'the Coach goal change is recorded wrongly: %', to_jsonb(event); end if;
end $$;

-- 1. The member, on their own rows.
create temp table attempts(ord int generated always as identity, label text, expected text, stmt text);
grant select on attempts to anon, authenticated;
insert into attempts(label,expected,stmt) values
  ('insert a goal plan','42501',$q$insert into public.goal_plans(user_id,primary_goal,status) values('d0000000-0000-4000-8000-00000000000a','maintain','paused')$q$),
  ('update a goal plan','42501',$q$update public.goal_plans set macro_targets='{"calories":1200,"protein":100,"carbs":100,"fat":40}', calorie_floor=1200 where user_id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('pause a goal plan','42501',$q$update public.goal_plans set status='paused' where user_id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('delete a goal plan','42501',$q$delete from public.goal_plans where user_id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('insert an approval row','42501',$q$insert into public.goal_events(user_id,event_type,reason,approval) values('d0000000-0000-4000-8000-00000000000a','updated','User-confirmed high-impact goal change','user-confirmed')$q$),
  ('insert a plain history row','42501',$q$insert into public.goal_events(user_id,event_type) values('d0000000-0000-4000-8000-00000000000a','updated')$q$),
  ('rewrite a history row','42501',$q$update public.goal_events set reason='x', before_jsonb='{}' where user_id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('mark a history row approved','42501',$q$update public.goal_events set approval='user-confirmed' where user_id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('delete history rows','42501',$q$delete from public.goal_events where user_id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('truncate history','42501',$q$truncate public.goal_events$q$),
  ('change calorie_target','42501',$q$update public.profiles set calorie_target=3400 where id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('change protein_target','42501',$q$update public.profiles set protein_target=200 where id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('change carbs_target','42501',$q$update public.profiles set carbs_target=300 where id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('change fat_target','42501',$q$update public.profiles set fat_target=90 where id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('change onboarding_complete','42501',$q$update public.profiles set onboarding_complete=false where id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('change a target together with a permitted column','42501',$q$update public.profiles set display_name='x', calorie_target=3400 where id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('insert a profile row','42501',$q$insert into public.profiles(id) values('d0000000-0000-4000-8000-00000000000a')$q$),
  -- A profile row takes its history rows with it, so the member may not remove it either.
  ('delete the profile row','42501',$q$delete from public.profiles where id='d0000000-0000-4000-8000-00000000000a'$q$),
  ('read the goal state','42501',$q$select public.goal_target_state('d0000000-0000-4000-8000-00000000000a')$q$),
  ('save a goal plan','42501',$q$select public.save_goal_with_history('d0000000-0000-4000-8000-00000000000a','{}'::jsonb,'{}'::jsonb,true,'User-confirmed high-impact goal change',gen_random_uuid())$q$),
  ('save profile targets','42501',$q$select public.save_profile_targets_with_history('d0000000-0000-4000-8000-00000000000a','{"calories":3400,"protein":150,"carbs":250,"fat":65}'::jsonb,'{}'::jsonb,true,false,'x',gen_random_uuid())$q$),
  ('write a plan with history','42501',$q$select public.write_goal_plan_with_history('d0000000-0000-4000-8000-00000000000a','{}'::jsonb,'x','user-confirmed',gen_random_uuid(),'{}'::jsonb)$q$),
  ('commit a Coach confirmation','42501',$q$select public.commit_coach_confirmation('d0000000-0000-4000-8000-00000000000a','d6000000-0000-4000-8000-000000000001','update_goal_plan','n',now()+interval '1 minute',current_date,gen_random_uuid(),'{}'::jsonb,null,false)$q$),
  -- The function a member could call before this migration no longer exists.
  ('save a goal plan with the removed signature','42883',$q$select public.save_goal_with_history('d0000000-0000-4000-8000-00000000000a','{}'::jsonb,'User-confirmed high-impact goal change',gen_random_uuid())$q$);

create function pg_temp.refused(who text) returns int language plpgsql as $$
declare attempt record; n int := 0;
begin
  for attempt in select * from attempts order by ord loop
    begin
      execute attempt.stmt;
      insert into results values (who || ': ' || attempt.label, 'ACCEPTED');
    exception when others then
      if sqlstate = attempt.expected then n := n + 1;
      else insert into results values (who || ': ' || attempt.label, 'refused for the wrong reason: ' || sqlstate || ' ' || sqlerrm); end if;
    end;
  end loop;
  return n;
end $$;

select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true) \gset
set local role authenticated;
do $$
declare n int; member_columns text;
begin
  n := pg_temp.refused('member A on own rows');
  if n <> 24 then insert into results values ('member A on own rows', 'refused ' || n || ' of 24'); end if;
  -- Still readable, and every other profiles column still writable.
  if (select count(*) from public.profiles where id=auth.uid())<>1 or (select count(*) from public.goal_plans where user_id=auth.uid())<>1
      or (select count(*) from public.goal_events where user_id=auth.uid())<>6
      or (select calorie_target from public.profiles where id=auth.uid())<>2200
    then insert into results values ('member A', 'cannot read own profile, plan or history'); end if;
  select string_agg(format('%1$I = %1$I', attname), ', ') into member_columns from pg_attribute
    where attrelid='public.profiles'::regclass and attnum>0 and not attisdropped
      and attname not in ('calorie_target','protein_target','carbs_target','fat_target','onboarding_complete');
  execute 'update public.profiles set ' || member_columns || ' where id = auth.uid()';
  update public.profiles set display_name='Member A', goal='maintain', preferences_jsonb='{"units":"metric"}' where id=auth.uid();
  perform public.merge_own_profile_preferences('{"likes":["oats"]}'::jsonb);
  if (select row(display_name,goal,preferences_jsonb) from public.profiles where id=auth.uid())
      is distinct from row('Member A'::text,'maintain'::text,'{"units":"metric","likes":["oats"]}'::jsonb)
    then insert into results values ('member A', 'cannot write own permitted profile columns'); end if;
end $$;
reset role;

-- 2. Another member, and the public key, against A's rows.
select set_config('request.jwt.claims', '{"sub":"d0000000-0000-4000-8000-00000000000b","role":"authenticated"}', true) \gset
set local role authenticated;
do $$
declare n int;
begin
  n := pg_temp.refused('member B on A''s rows');
  if n <> 24 then insert into results values ('member B on A''s rows', 'refused ' || n || ' of 24'); end if;
  if exists(select from public.profiles where id='d0000000-0000-4000-8000-00000000000a')
      or exists(select from public.goal_plans where user_id='d0000000-0000-4000-8000-00000000000a')
      or exists(select from public.goal_events where user_id='d0000000-0000-4000-8000-00000000000a')
    then insert into results values ('member B', 'reads A''s profile, plan or history'); end if;
  update public.profiles set display_name='taken' where id='d0000000-0000-4000-8000-00000000000a';
  get diagnostics n = row_count;
  if n <> 0 then insert into results values ('member B', 'changed A''s profile'); end if;
end $$;
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true) \gset
set local role anon;
do $$
declare n int;
begin
  n := pg_temp.refused('public key');
  if n <> 24 then insert into results values ('public key', 'refused ' || n || ' of 24'); end if;
  if exists(select from public.profiles) or exists(select from public.goal_plans) or exists(select from public.goal_events)
    then insert into results values ('public key', 'reads a profile, plan or history'); end if;
end $$;
reset role;

do $$
declare
  a uuid := 'd0000000-0000-4000-8000-00000000000a';
  bad text;
begin
  select string_agg(label || ' -> ' || outcome, E'\n') into bad from results;
  if bad is not null then raise exception E'goal writes are not limited to the server:\n%', bad; end if;
  -- Nothing the refused attempts named was stored.
  if (select row(display_name,calorie_target,protein_target,carbs_target,fat_target,onboarding_complete) from public.profiles where id=a)
      is distinct from row('Member A'::text,2200,160,220,70,true)
      or (select row(status,calorie_floor,macro_targets->>'calories') from public.goal_plans where user_id=a) is distinct from row('active'::text,1500,'2300'::text)
      or (select count(*) from public.goal_events where user_id=a)<>6
      or (select count(*) from public.goal_events where user_id=a and approval='user-confirmed')<>2
      or exists(select from public.goal_events where user_id=a and reason in ('x','forged'))
    then raise exception 'a refused write changed stored goal data'; end if;
  -- 5. The history leaves with its account, and only with it.
  delete from auth.users where id=a;
  if exists(select from public.goal_events where user_id=a) or exists(select from public.goal_plans where user_id=a)
      or not exists(select from public.goal_events where user_id='d0000000-0000-4000-8000-00000000000b')
    then raise exception 'account deletion did not remove exactly the account''s goal history'; end if;
end $$;
rollback;
