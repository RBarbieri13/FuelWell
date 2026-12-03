-- Boundary writes against the goal limit CHECK constraints of 20261120000100_goal_target_policy.sql:
-- one step below, at and one step above every bound, floor above ceiling, and the calorie target
-- outside floor and ceiling. Each row breaks at most the one limit it names (its macro energy stays
-- consistent with its calories), and a rejection counts only when it names the limit constraint.
-- Since 20261203130000 a signed-in member can no longer write these tables, so every case is
-- written twice: through the server's function (save_goal_with_history or
-- save_profile_targets_with_history), which is how targets are written now, and straight
-- to the table as the fixture owner, which shows the limit does not depend on the path.
begin;
insert into auth.users(id,email) values ('e7000000-0000-4000-8000-00000000000a','goal-limits@example.invalid');
insert into public.goal_plans(id,user_id,primary_goal) values ('e7100000-0000-4000-8000-000000000001','e7000000-0000-4000-8000-00000000000a','maintain');
create temp table cases(ord int generated always as identity, label text, kind text, floor numeric, ceiling numeric,
  calories numeric, protein numeric, carbs numeric, fat numeric, weight numeric, rate numeric, expected text);
create temp table results(label text, write text, outcome text, expected text);
grant all on cases, results to authenticated;
-- Bounds: floor 1200..5000, ceiling floor..7000, calories floor..ceiling, protein 40..400, carbs 40..800,
-- fat 20..250, target weight 35..300 kg or none, weekly rate 0..1.5 kg or none.
insert into cases(label,kind,floor,ceiling,calories,protein,carbs,fat,weight,rate,expected) values
 ('floor 1199','plan',1199,2500,2000,150,250,65,null,null,'goal_plans_target_limits'),
 ('floor 1200','plan',1200,2500,2000,150,250,65,null,null,'ok'),
 ('floor 1201','plan',1201,2500,2000,150,250,65,null,null,'ok'),
 ('floor 4999','plan',4999,7000,5500,150,250,65,null,null,'ok'),
 ('floor 5000','plan',5000,7000,5500,150,250,65,null,null,'ok'),
 ('floor 5001','plan',5001,7000,5500,150,250,65,null,null,'goal_plans_target_limits'),
 ('ceiling 6999','plan',1500,6999,2000,150,250,65,null,null,'ok'),
 ('ceiling 7000','plan',1500,7000,2000,150,250,65,null,null,'ok'),
 ('ceiling 7001','plan',1500,7001,2000,150,250,65,null,null,'goal_plans_target_limits'),
 ('ceiling one below floor','plan',2000,1999,2000,150,250,65,null,null,'goal_plans_target_limits'),
 ('ceiling equal to floor','plan',2000,2000,2000,150,250,65,null,null,'ok'),
 ('ceiling one above floor','plan',2000,2001,2000,150,250,65,null,null,'ok'),
 ('calories one below floor','plan',1500,2500,1499,150,250,65,null,null,'goal_plans_target_limits'),
 ('calories at floor','plan',1500,2500,1500,150,250,65,null,null,'ok'),
 ('calories one above floor','plan',1500,2500,1501,150,250,65,null,null,'ok'),
 ('calories one below ceiling','plan',1500,2500,2499,150,250,65,null,null,'ok'),
 ('calories at ceiling','plan',1500,2500,2500,150,250,65,null,null,'ok'),
 ('calories one above ceiling','plan',1500,2500,2501,150,250,65,null,null,'goal_plans_target_limits'),
 ('calories 1199 under the lowest floor','plan',1200,7000,1199,150,250,65,null,null,'goal_plans_target_limits'),
 ('calories 1200 at the lowest floor','plan',1200,7000,1200,150,250,65,null,null,'ok'),
 ('calories 7000 at the highest ceiling','plan',1200,7000,7000,150,250,65,null,null,'ok'),
 ('calories 7001 over the highest ceiling','plan',1200,7000,7001,150,250,65,null,null,'goal_plans_target_limits'),
 ('protein 39','plan',1500,2500,2000,39,250,65,null,null,'goal_plans_target_limits'),
 ('protein 40','plan',1500,2500,2000,40,250,65,null,null,'ok'),
 ('protein 41','plan',1500,2500,2000,41,250,65,null,null,'ok'),
 ('protein 399','plan',1500,2500,2000,399,250,65,null,null,'ok'),
 ('protein 400','plan',1500,2500,2000,400,250,65,null,null,'ok'),
 ('protein 401','plan',1500,2500,2000,401,250,65,null,null,'goal_plans_target_limits'),
 ('carbs 39','plan',1500,2500,2000,150,39,65,null,null,'goal_plans_target_limits'),
 ('carbs 40','plan',1500,2500,2000,150,40,65,null,null,'ok'),
 ('carbs 41','plan',1500,2500,2000,150,41,65,null,null,'ok'),
 ('carbs 799','plan',1500,2500,2000,150,799,65,null,null,'ok'),
 ('carbs 800','plan',1500,2500,2000,150,800,65,null,null,'ok'),
 ('carbs 801','plan',1500,2500,2000,150,801,65,null,null,'goal_plans_target_limits'),
 ('fat 19','plan',1500,2500,2000,150,250,19,null,null,'goal_plans_target_limits'),
 ('fat 20','plan',1500,2500,2000,150,250,20,null,null,'ok'),
 ('fat 21','plan',1500,2500,2000,150,250,21,null,null,'ok'),
 ('fat 249','plan',1500,2500,2000,150,250,249,null,null,'ok'),
 ('fat 250','plan',1500,2500,2000,150,250,250,null,null,'ok'),
 ('fat 251','plan',1500,2500,2000,150,250,251,null,null,'goal_plans_target_limits'),
 ('target weight 34.9','plan',1500,2500,2000,150,250,65,34.9,null,'goal_plans_target_limits'),
 ('target weight 35','plan',1500,2500,2000,150,250,65,35,null,'ok'),
 ('target weight 35.1','plan',1500,2500,2000,150,250,65,35.1,null,'ok'),
 ('target weight 299.9','plan',1500,2500,2000,150,250,65,299.9,null,'ok'),
 ('target weight 300','plan',1500,2500,2000,150,250,65,300,null,'ok'),
 ('target weight 300.1','plan',1500,2500,2000,150,250,65,300.1,null,'goal_plans_target_limits'),
 ('weekly rate -0.01','plan',1500,2500,2000,150,250,65,null,-0.01,'goal_plans_target_limits'),
 ('weekly rate 0','plan',1500,2500,2000,150,250,65,null,0,'ok'),
 ('weekly rate 0.01','plan',1500,2500,2000,150,250,65,null,0.01,'ok'),
 ('weekly rate 1.49','plan',1500,2500,2000,150,250,65,null,1.49,'ok'),
 ('weekly rate 1.5','plan',1500,2500,2000,150,250,65,null,1.5,'ok'),
 ('weekly rate 1.51','plan',1500,2500,2000,150,250,65,null,1.51,'goal_plans_target_limits'),
 ('profile calories 1199','profile',null,null,1199,150,250,65,null,null,'profiles_target_limits'),
 ('profile calories 1200','profile',null,null,1200,150,250,65,null,null,'ok'),
 ('profile calories 1201','profile',null,null,1201,150,250,65,null,null,'ok'),
 ('profile calories 6999','profile',null,null,6999,150,250,65,null,null,'ok'),
 ('profile calories 7000','profile',null,null,7000,150,250,65,null,null,'ok'),
 ('profile calories 7001','profile',null,null,7001,150,250,65,null,null,'profiles_target_limits'),
 ('profile protein 39','profile',null,null,2000,39,250,65,null,null,'profiles_target_limits'),
 ('profile protein 40','profile',null,null,2000,40,250,65,null,null,'ok'),
 ('profile protein 41','profile',null,null,2000,41,250,65,null,null,'ok'),
 ('profile protein 399','profile',null,null,2000,399,250,65,null,null,'ok'),
 ('profile protein 400','profile',null,null,2000,400,250,65,null,null,'ok'),
 ('profile protein 401','profile',null,null,2000,401,250,65,null,null,'profiles_target_limits'),
 ('profile carbs 39','profile',null,null,2000,150,39,65,null,null,'profiles_target_limits'),
 ('profile carbs 40','profile',null,null,2000,150,40,65,null,null,'ok'),
 ('profile carbs 41','profile',null,null,2000,150,41,65,null,null,'ok'),
 ('profile carbs 799','profile',null,null,2000,150,799,65,null,null,'ok'),
 ('profile carbs 800','profile',null,null,2000,150,800,65,null,null,'ok'),
 ('profile carbs 801','profile',null,null,2000,150,801,65,null,null,'profiles_target_limits'),
 ('profile fat 19','profile',null,null,2000,150,250,19,null,null,'profiles_target_limits'),
 ('profile fat 20','profile',null,null,2000,150,250,20,null,null,'ok'),
 ('profile fat 21','profile',null,null,2000,150,250,21,null,null,'ok'),
 ('profile fat 249','profile',null,null,2000,150,250,249,null,null,'ok'),
 ('profile fat 250','profile',null,null,2000,150,250,250,null,null,'ok'),
 ('profile fat 251','profile',null,null,2000,150,250,251,null,null,'profiles_target_limits');

select set_config('request.jwt.claims', '{"sub":"e7000000-0000-4000-8000-00000000000a","role":"authenticated"}', true) \gset
do $$
declare
  k record; write text; statement text; outcome text; macros text;
begin
  for k in select * from cases order by ord loop
    macros := format('jsonb_build_object(''calories'',%L::numeric,''protein'',%L::numeric,''carbs'',%L::numeric,''fat'',%L::numeric)',
      k.calories, k.protein, k.carbs, k.fat);
    foreach write in array case k.kind when 'plan' then array['function','insert','update'] else array['function','update'] end loop
      statement := case
        when k.kind = 'profile' and write = 'function' then 'select public.save_profile_targets_with_history(auth.uid(), ' || macros
          || ', public.goal_target_state(auth.uid()), false, false, ''fixture'', gen_random_uuid())'
        when k.kind = 'profile' then format('update public.profiles set calorie_target=%L, protein_target=%L, carbs_target=%L, fat_target=%L where id=auth.uid()',
          k.calories, k.protein, k.carbs, k.fat)
        when write = 'function' then format('select public.save_goal_with_history(auth.uid(), jsonb_strip_nulls(jsonb_build_object('
          || '''id'',''e7100000-0000-4000-8000-000000000002'',''primaryGoal'',''maintain'',''goalReason'',''fixture'',''proteinStrategy'',''standard'','
          || '''trainingPriority'',''general'',''adaptationPolicy'',''conservative'',''status'',''paused'',''calorieFloor'',%L::numeric,'
          || '''calorieCeiling'',%L::numeric,''targetWeightKg'',%L::numeric,''weeklyRateKg'',%L::numeric,''macroTargets'',', k.floor, k.ceiling, k.weight, k.rate)
          || macros || ')), public.goal_target_state(auth.uid()), false, ''fixture'', gen_random_uuid())'
        when write = 'insert' then format('insert into public.goal_plans(user_id,primary_goal,status,calorie_floor,calorie_ceiling,target_weight_kg,weekly_rate_kg,macro_targets) '
          || 'values (auth.uid(),''maintain'',''paused'',%L,%L,%L,%L,', k.floor, k.ceiling, k.weight, k.rate) || macros || ')'
        else format('update public.goal_plans set calorie_floor=%L, calorie_ceiling=%L, target_weight_kg=%L, weekly_rate_kg=%L, macro_targets=',
          k.floor, k.ceiling, k.weight, k.rate) || macros || ' where id=''e7100000-0000-4000-8000-000000000001''' end;
      begin
        execute statement;
        outcome := 'ok';
      exception when check_violation then
        get stacked diagnostics outcome = constraint_name;
      end;
      insert into results values (k.label, write, outcome, k.expected);
    end loop;
  end loop;
  -- A macro stored as text instead of a number is refused by the same constraint.
  begin
    update public.goal_plans set macro_targets='{"calories":2000,"protein":"150","carbs":250,"fat":65}' where id='e7100000-0000-4000-8000-000000000001';
    outcome := 'ok';
  exception when check_violation then
    get stacked diagnostics outcome = constraint_name;
  end;
  insert into results values ('protein given as text', 'update', outcome, 'goal_plans_target_limits');
end $$;
do $$
declare bad text;
begin
  select string_agg(format('%s (%s): got %s, expected %s', label, write, outcome, expected), E'\n') into bad
    from results where outcome <> expected;
  if bad is not null then raise exception E'goal limit boundary not enforced as written in the migration:\n%', bad; end if;
  if (select count(*) from results where write <> 'function') <> 129 then raise exception 'expected 129 direct writes, ran %', (select count(*) from results where write <> 'function'); end if;
  if (select count(*) from results where write = 'function') <> 76 then raise exception 'expected 76 writes through the server functions, ran %', (select count(*) from results where write = 'function'); end if;
  -- An accepted function write is stored with its history row; a refused one leaves neither.
  if (select count(*) from public.goal_events where user_id='e7000000-0000-4000-8000-00000000000a')
      <> (select count(*) from results where write = 'function' and outcome = 'ok')
    then raise exception 'history rows do not match the accepted function writes'; end if;
  -- Nothing outside the limits is stored for this user.
  if exists(select from public.goal_plans where user_id='e7000000-0000-4000-8000-00000000000a' and not (
      calorie_floor between 1200 and 5000 and calorie_ceiling between calorie_floor and 7000
      and (macro_targets->>'calories')::numeric between calorie_floor and calorie_ceiling
      and (macro_targets->>'protein')::numeric between 40 and 400 and (macro_targets->>'carbs')::numeric between 40 and 800
      and (macro_targets->>'fat')::numeric between 20 and 250
      and coalesce(target_weight_kg between 35 and 300, true) and coalesce(weekly_rate_kg between 0 and 1.5, true)))
    then raise exception 'a plan outside the limits was stored'; end if;
  if (select row(calorie_target,protein_target,carbs_target,fat_target) from public.profiles where id='e7000000-0000-4000-8000-00000000000a')
      is distinct from row(2000,150,250,250) then raise exception 'the last accepted profile update is not stored'; end if;
end $$;
rollback;
