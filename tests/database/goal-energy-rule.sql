-- The rule the app applies in src/lib/goal-target-policy.ts (macro energy at 4, 4 and 9 kcal per
-- gram may differ from the calorie target by at most 0.7 of the larger of the two) must hold
-- in the database too. Since 20261203130000 a signed-in member can no longer write these
-- tables, so each case is written through the server's function (save_goal_with_history or
-- save_profile_targets_with_history), which is how targets are written now, and straight to the
-- table as the fixture owner, which shows the rule does not depend on the path. A rejection
-- counts only when it names the expected constraint.
begin;
insert into auth.users(id,email) values ('e5000000-0000-4000-8000-00000000000a','energy-rule@example.invalid');
insert into public.goal_plans(id,user_id,primary_goal,calorie_floor,calorie_ceiling)
  values ('e5100000-0000-4000-8000-000000000001','e5000000-0000-4000-8000-00000000000a','maintain',1200,7000);
create temp table cases(ord int generated always as identity, label text, kind text,
  calories numeric, protein numeric, carbs numeric, fat numeric, expected text);
create temp table results(label text, write text, outcome text, expected text);
grant all on cases, results to authenticated;
-- expected: 'ok', or the constraint that must reject the write.
insert into cases(label,kind,calories,protein,carbs,fat,expected) values
 ('the reported contradiction: 1200 kcal against 7050 kcal of macros','plan',1200,400,800,250,'goal_plans_target_macro_energy'),
 ('the opposite contradiction: 7000 kcal against 500 kcal of macros','plan',7000,40,40,20,'goal_plans_target_macro_energy'),
 ('a plan that kept old macros after a calorie edit: 7000 against 1805','plan',7000,100,250,45,'goal_plans_target_macro_energy'),
 ('consistent default plan','plan',2000,150,250,65,'ok'),
 ('macros add up exactly','plan',2185,150,250,65,'ok'),
 ('gap 0.684, inside','plan',2000,400,800,170,'ok'),
 ('gap 0.716, outside','plan',2000,400,800,250,'goal_plans_target_macro_energy'),
 ('gap 0.689, inside','plan',7000,100,400,20,'ok'),
 ('gap 0.746, outside','plan',7000,100,300,20,'goal_plans_target_macro_energy'),
 ('gap exactly 0.7 below the target (900 against 3000) is allowed, as in the app','plan',3000,100,80,20,'ok'),
 ('one gram past that edge (896 against 3000)','plan',3000,100,79,20,'goal_plans_target_macro_energy'),
 ('gap exactly 0.7 above the target (4000 against 1200) is allowed','plan',1200,400,555,20,'ok'),
 ('one gram past that edge (4004 against 1200)','plan',1200,400,556,20,'goal_plans_target_macro_energy'),
 -- A missing macro is refused by the limit rule, as the app refuses it by shape: the energy rule stays out of it.
 ('a plan with a macro missing','plan',2000,null,250,65,'goal_plans_target_limits'),
 -- When the limit rule and the energy rule both fail, the limit rule answers, as in the app.
 ('calories above the ceiling and contradicting the macros','plan',7001,40,40,20,'goal_plans_target_limits'),
 ('the reported contradiction on profile targets','profile',1200,400,800,250,'profiles_target_macro_energy'),
 ('the opposite contradiction on profile targets','profile',7000,40,40,20,'profiles_target_macro_energy'),
 ('consistent profile targets','profile',2000,150,250,65,'ok'),
 ('profile gap exactly 0.7 is allowed','profile',3000,100,80,20,'ok'),
 ('profile one gram past the edge','profile',3000,100,79,20,'profiles_target_macro_energy'),
 ('profile calories without macros','profile',2000,null,null,null,'ok'),
 ('profile macros without calories','profile',null,150,250,65,'ok'),
 -- The app reads a NULL target as its default (2000, 150, 250, 65), so a row with some
 -- targets missing is judged with those filled in.
 ('the reported contradiction with fat left out: 1200 against 5385','profile',1200,400,800,null,'profiles_target_macro_energy'),
 ('contradictory profile without calories: 2000 against 7050','profile',null,400,800,250,'profiles_target_macro_energy'),
 ('contradictory profile without protein: 1200 against 6050','profile',1200,null,800,250,'profiles_target_macro_energy'),
 ('contradictory profile without carbs: 1200 against 4850','profile',1200,400,null,250,'profiles_target_macro_energy'),
 ('consistent profile without protein','profile',2000,null,250,65,'ok'),
 ('consistent profile without carbs','profile',2000,150,null,65,'ok'),
 ('consistent profile without fat','profile',2000,150,250,null,'ok'),
 ('profile without any target','profile',null,null,null,null,'ok'),
 ('profile calories above the limit and contradicting the macros','profile',7001,40,40,20,'profiles_target_limits');

select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-00000000000a","role":"authenticated"}', true) \gset
-- A plan written without macros takes the column default, which satisfies the rule.
insert into public.goal_plans(user_id,primary_goal,status) values ('e5000000-0000-4000-8000-00000000000a','maintain','paused');
do $$
declare
  k record; write text; statement text; outcome text; macros text;
begin
  for k in select * from cases order by ord loop
    macros := format('jsonb_strip_nulls(jsonb_build_object(''calories'',%L::numeric,''protein'',%L::numeric,''carbs'',%L::numeric,''fat'',%L::numeric))',
      k.calories, k.protein, k.carbs, k.fat);
    -- The profile function takes four whole targets, so a case that leaves one out has no function write.
    foreach write in array case when k.kind = 'plan' then array['function','insert','update']
        when num_nulls(k.calories, k.protein, k.carbs, k.fat) = 0 then array['function','update'] else array['update'] end loop
      statement := case
        when k.kind = 'profile' and write = 'function' then 'select public.save_profile_targets_with_history(auth.uid(), ' || macros
          || ', public.goal_target_state(auth.uid()), false, false, ''fixture'', gen_random_uuid())'
        when k.kind = 'profile' then format('update public.profiles set calorie_target=%L, protein_target=%L, carbs_target=%L, fat_target=%L where id=auth.uid()',
          k.calories, k.protein, k.carbs, k.fat)
        when write = 'function' then 'select public.save_goal_with_history(auth.uid(), jsonb_build_object('
          || '''id'',''e5100000-0000-4000-8000-000000000004'',''primaryGoal'',''maintain'',''goalReason'',''fixture'',''proteinStrategy'',''standard'','
          || '''trainingPriority'',''general'',''adaptationPolicy'',''conservative'',''status'',''paused'',''calorieFloor'',1200,''calorieCeiling'',7000,'
          || '''macroTargets'',' || macros || '), public.goal_target_state(auth.uid()), false, ''fixture'', gen_random_uuid())'
        when write = 'insert' then 'insert into public.goal_plans(user_id,primary_goal,status,calorie_floor,calorie_ceiling,macro_targets) '
          || 'values (auth.uid(),''maintain'',''paused'',1200,7000,' || macros || ')'
        else 'update public.goal_plans set macro_targets=' || macros || ' where id=''e5100000-0000-4000-8000-000000000001''' end;
      begin
        execute statement;
        outcome := 'ok';
      exception when check_violation then
        get stacked diagnostics outcome = constraint_name;
      end;
      insert into results values (k.label, write, outcome, k.expected);
    end loop;
  end loop;
end $$;
do $$
declare bad text;
begin
  select string_agg(format('%s (%s): got %s, expected %s', label, write, outcome, expected), E'\n') into bad
    from results where outcome <> expected;
  if bad is not null then raise exception E'goal energy rule differs from the app rule:\n%', bad; end if;
  if (select count(*) from results where write <> 'function') <> 46 then raise exception 'expected 46 direct writes, ran %', (select count(*) from results where write <> 'function'); end if;
  if (select count(*) from results where write = 'function') <> 21 then raise exception 'expected 21 writes through the server functions, ran %', (select count(*) from results where write = 'function'); end if;
  -- An accepted function write is stored with its history row and a refused one leaves neither.
  -- One accepted profile call sends the targets already stored, which changes nothing and so writes no row.
  if (select count(*) from public.goal_events where user_id='e5000000-0000-4000-8000-00000000000a')
      <> (select count(*) from results where write = 'function' and outcome = 'ok') - 1
    then raise exception 'history rows do not match the accepted function writes'; end if;
  if (select macro_targets from public.goal_plans where id='e5100000-0000-4000-8000-000000000004')
      <> '{"calories":1200,"protein":400,"carbs":555,"fat":20}'::jsonb then raise exception 'the last accepted function write of the plan is not stored'; end if;
  -- Rejected writes left nothing behind, and the last accepted update is what is stored.
  if exists(select from public.goal_plans where user_id='e5000000-0000-4000-8000-00000000000a'
      and (macro_targets->>'calories')::numeric = 1200 and (macro_targets->>'protein')::numeric = 400 and (macro_targets->>'carbs')::numeric = 800)
    then raise exception 'a contradictory plan was stored'; end if;
  if (select macro_targets from public.goal_plans where id='e5100000-0000-4000-8000-000000000001')
      <> '{"calories":1200,"protein":400,"carbs":555,"fat":20}'::jsonb then raise exception 'the last accepted plan update is not stored'; end if;
  if (select row(calorie_target,protein_target,carbs_target,fat_target) from public.profiles where id='e5000000-0000-4000-8000-00000000000a')
      is distinct from row(null::int,null::int,null::int,null::int) then raise exception 'the last accepted profile update is not stored'; end if;
end $$;
-- Rows stored before the rule existed. Triggers do not fire in replica mode, which is how
-- these two get in; the limit rule is a CHECK and both satisfy it. Such a row must keep
-- accepting edits to its other columns, and only a write that sets its targets is judged.
insert into auth.users(id,email) values ('e5000000-0000-4000-8000-00000000000b','energy-stored@example.invalid');
set local session_replication_role = replica;
update public.profiles set calorie_target=1200, protein_target=400, carbs_target=800, fat_target=250
  where id='e5000000-0000-4000-8000-00000000000b';
insert into public.goal_plans(id,user_id,primary_goal,status,calorie_floor,calorie_ceiling,macro_targets)
  values ('e5100000-0000-4000-8000-000000000002','e5000000-0000-4000-8000-00000000000b','maintain','active',1200,7000,
    '{"calories":7000,"protein":40,"carbs":40,"fat":20}');
set local session_replication_role = origin;
create temp table stored_cases(ord int generated always as identity, label text, expected text, statement text);
create temp table stored_results(label text, outcome text, expected text);
grant all on stored_cases, stored_results to authenticated;
insert into stored_cases(label,expected,statement) values
 ('stored profile: name edit','ok',$q$update public.profiles set display_name='Renamed' where id=auth.uid()$q$),
 ('stored profile: preferences edit','ok',$q$update public.profiles set preferences_jsonb='{"units":"metric"}' where id=auth.uid()$q$),
 ('stored profile: onboarding completed through save_profile_targets_with_history with the same targets','ok',
   $q$select public.save_profile_targets_with_history(auth.uid(), '{"calories":1200,"protein":400,"carbs":800,"fat":250}', public.goal_target_state(auth.uid()), false, true, 'fixture', 'e5200000-0000-4000-8000-000000000005')$q$),
 ('stored profile: save_profile_targets_with_history with one target changed and still contradictory','profiles_target_macro_energy',
   $q$select public.save_profile_targets_with_history(auth.uid(), '{"calories":1200,"protein":400,"carbs":800,"fat":249}', public.goal_target_state(auth.uid()), false, false, 'fixture', 'e5200000-0000-4000-8000-000000000006')$q$),
 ('stored profile: onboarding flag with the same targets sent again','ok',
   $q$update public.profiles set onboarding_complete=true, calorie_target=1200, protein_target=400, carbs_target=800, fat_target=250 where id=auth.uid()$q$),
 ('stored profile: one target changed and still contradictory','profiles_target_macro_energy',$q$update public.profiles set fat_target=249 where id=auth.uid()$q$),
 ('stored profile: calories changed and still contradictory','profiles_target_macro_energy',$q$update public.profiles set calorie_target=1300 where id=auth.uid()$q$),
 ('stored profile: targets corrected','ok',$q$update public.profiles set calorie_target=2000, protein_target=150, carbs_target=250, fat_target=65 where id=auth.uid()$q$),
 ('corrected profile: contradictory targets again','profiles_target_macro_energy',
   $q$update public.profiles set calorie_target=1200, protein_target=400, carbs_target=800, fat_target=250 where id=auth.uid()$q$),
 ('stored plan: reason edit','ok',$q$update public.goal_plans set goal_reason='edited' where id='e5100000-0000-4000-8000-000000000002'$q$),
 ('stored plan: status edit with the same macros sent again','ok',
   $q$update public.goal_plans set status='paused', macro_targets='{"fat":20,"carbs":40,"protein":40,"calories":7000}' where id='e5100000-0000-4000-8000-000000000002'$q$),
 ('stored plan: saved through save_goal_with_history with the same macros','ok',
   $q$select public.save_goal_with_history(auth.uid(), '{"id":"e5100000-0000-4000-8000-000000000002","primaryGoal":"maintain","goalReason":"saved","proteinStrategy":"standard","trainingPriority":"general","calorieFloor":1200,"calorieCeiling":7000,"macroTargets":{"calories":7000,"protein":40,"carbs":40,"fat":20},"adaptationPolicy":"conservative","status":"active"}', public.goal_target_state(auth.uid()), false, 'fixture', 'e5200000-0000-4000-8000-000000000001')$q$),
 ('stored plan: one macro changed and still contradictory','goal_plans_target_macro_energy',
   $q$update public.goal_plans set macro_targets='{"calories":7000,"protein":41,"carbs":40,"fat":20}' where id='e5100000-0000-4000-8000-000000000002'$q$),
 ('stored plan: save_goal_with_history with changed, contradictory macros','goal_plans_target_macro_energy',
   $q$select public.save_goal_with_history(auth.uid(), '{"id":"e5100000-0000-4000-8000-000000000002","primaryGoal":"maintain","goalReason":"saved","proteinStrategy":"standard","trainingPriority":"general","calorieFloor":1200,"calorieCeiling":7000,"macroTargets":{"calories":6900,"protein":40,"carbs":40,"fat":20},"adaptationPolicy":"conservative","status":"active"}', public.goal_target_state(auth.uid()), false, 'fixture', 'e5200000-0000-4000-8000-000000000002')$q$),
 ('stored plan: save_goal_with_history with corrected macros','ok',
   $q$select public.save_goal_with_history(auth.uid(), '{"id":"e5100000-0000-4000-8000-000000000002","primaryGoal":"maintain","goalReason":"corrected","proteinStrategy":"standard","trainingPriority":"general","calorieFloor":1200,"calorieCeiling":7000,"macroTargets":{"calories":2000,"protein":150,"carbs":250,"fat":65},"adaptationPolicy":"conservative","status":"active"}', public.goal_target_state(auth.uid()), false, 'fixture', 'e5200000-0000-4000-8000-000000000003')$q$),
 ('corrected plan: contradictory macros again','goal_plans_target_macro_energy',
   $q$update public.goal_plans set macro_targets='{"calories":7000,"protein":40,"carbs":40,"fat":20}' where id='e5100000-0000-4000-8000-000000000002'$q$),
 ('new plan saved through save_goal_with_history with contradictory macros','goal_plans_target_macro_energy',
   $q$select public.save_goal_with_history(auth.uid(), '{"id":"e5100000-0000-4000-8000-000000000003","primaryGoal":"maintain","goalReason":"new","proteinStrategy":"standard","trainingPriority":"general","calorieFloor":1200,"calorieCeiling":7000,"macroTargets":{"calories":7000,"protein":40,"carbs":40,"fat":20},"adaptationPolicy":"conservative","status":"paused"}', public.goal_target_state(auth.uid()), false, 'fixture', 'e5200000-0000-4000-8000-000000000004')$q$);
select set_config('request.jwt.claims', '{"sub":"e5000000-0000-4000-8000-00000000000b","role":"authenticated"}', true) \gset
do $$
declare
  k record; outcome text;
begin
  for k in select * from stored_cases order by ord loop
    begin
      execute k.statement;
      outcome := 'ok';
    exception when check_violation then
      get stacked diagnostics outcome = constraint_name;
    end;
    insert into stored_results values (k.label, outcome, k.expected);
  end loop;
end $$;
do $$
declare bad text; outcome text;
begin
  select string_agg(format('%s: got %s, expected %s', label, s.outcome, expected), E'\n') into bad
    from stored_results s where s.outcome <> expected;
  if bad is not null then raise exception E'a row stored before the energy rule is handled wrongly:\n%', bad; end if;
  if (select count(*) from stored_results) <> 17 then raise exception 'expected 17 stored-row writes, ran %', (select count(*) from stored_results); end if;
  -- The function write that completed onboarding on the stored contradictory targets left its history row.
  if not exists(select from public.goal_events where id='e5200000-0000-4000-8000-000000000005'
      and after_jsonb = '{"calories":1200,"protein":400,"carbs":800,"fat":250,"onboardingComplete":true}'::jsonb)
    then raise exception 'completing onboarding on stored targets left no history row'; end if;
  if (select row(display_name,preferences_jsonb,onboarding_complete,calorie_target,protein_target,carbs_target,fat_target)
        from public.profiles where id='e5000000-0000-4000-8000-00000000000b')
      is distinct from row('Renamed'::text,'{"units":"metric"}'::jsonb,true,2000,150,250,65)
    then raise exception 'the stored profile does not hold its accepted edits'; end if;
  if (select row(goal_reason,status,macro_targets) from public.goal_plans where id='e5100000-0000-4000-8000-000000000002')
      is distinct from row('corrected'::text,'active'::text,'{"calories":2000,"protein":150,"carbs":250,"fat":65}'::jsonb)
    then raise exception 'the stored plan does not hold its accepted edits'; end if;
  if exists(select from public.goal_plans where id='e5100000-0000-4000-8000-000000000003')
    then raise exception 'a contradictory plan was stored through save_goal_with_history'; end if;
  -- The rule does not depend on the writing role: the Coach preference patch and an
  -- account's first profile row are written by definer functions, as this superuser.
  set local session_replication_role = replica;
  update public.profiles set calorie_target=7000, protein_target=40, carbs_target=40, fat_target=20 where id='e5000000-0000-4000-8000-00000000000b';
  insert into auth.users(id,email) values ('e5000000-0000-4000-8000-00000000000c','energy-insert@example.invalid');
  set local session_replication_role = origin;
  update public.profiles set preferences_jsonb=preferences_jsonb||'{"likes":["oats"]}' where id='e5000000-0000-4000-8000-00000000000b';
  begin
    update public.profiles set protein_target=41 where id='e5000000-0000-4000-8000-00000000000b';
    raise exception 'a target changed on a stored contradictory profile and it stayed contradictory';
  exception when check_violation then
    get stacked diagnostics outcome = constraint_name;
    if outcome <> 'profiles_target_macro_energy' then raise; end if;
  end;
  begin
    insert into public.profiles(id,calorie_target,protein_target,carbs_target,fat_target)
      values ('e5000000-0000-4000-8000-00000000000c',1200,400,800,250);
    raise exception 'a profile was inserted with contradictory targets';
  exception when check_violation then
    get stacked diagnostics outcome = constraint_name;
    if outcome <> 'profiles_target_macro_energy' then raise; end if;
  end;
  insert into public.profiles(id,calorie_target,protein_target,carbs_target,fat_target)
    values ('e5000000-0000-4000-8000-00000000000c',2000,150,250,65);
end $$;
rollback;
