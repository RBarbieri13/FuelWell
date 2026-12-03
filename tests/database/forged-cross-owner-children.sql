-- Forged cross-owner children written the way a signed-in client could write them directly,
-- as role authenticated through the Data API: user A writes a child row under user B's parent.
-- Every attempt must fail, B's rows must be untouched, and legitimate A children must work.
begin;
insert into auth.users(id,email) values
 ('a0000000-0000-4000-8000-00000000000a','a@example.invalid'),
 ('b0000000-0000-4000-8000-00000000000b','b@example.invalid');
-- Seed B's parents as superuser
insert into public.workout_sessions(id,user_id,title) values('b1000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','B session');
insert into public.workout_exercises(id,user_id,workout_session_id,name,position) values('b2000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','b1000000-0000-4000-8000-000000000001','B ex',0);
insert into public.workout_sets(id,user_id,workout_session_id,workout_exercise_id,set_number) values('b3000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','b1000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001',1);
insert into public.grocery_lists(id,user_id) values('b4000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b');
insert into public.grocery_items(id,user_id,grocery_list_id,name) values('b5000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','b4000000-0000-4000-8000-000000000001','B milk');
insert into public.coach_conversations(id,user_id) values('b6000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b');
insert into public.coach_messages(id,conversation_id,role) values('b7000000-0000-4000-8000-000000000001','b6000000-0000-4000-8000-000000000001','user');
insert into public.meals(id,user_id,meal_type,name) values('b9000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','lunch','B lunch');
insert into public.meal_items(id,meal_id,custom_name,calories) values('b9100000-0000-4000-8000-000000000001','b9000000-0000-4000-8000-000000000001','B rice',200);
insert into public.recipes(id,user_id,name) values('ba000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','B recipe');
insert into public.recipe_ingredients(id,recipe_id,custom_name,amount) values('ba100000-0000-4000-8000-000000000001','ba000000-0000-4000-8000-000000000001','B flour',1);
-- Parents of the five references closed in 20261203100000 (B's, then A's own).
insert into public.daily_logs(id,user_id,log_date) values('bb000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','2026-01-01');
insert into public.goal_plans(id,user_id,primary_goal) values('bc000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','maintain');
insert into public.connected_accounts(id,user_id,provider) values('bd000000-0000-4000-8000-000000000001','b0000000-0000-4000-8000-00000000000b','garmin');
insert into public.recipes(id,user_id,name,is_public) values('ba000000-0000-4000-8000-000000000002','b0000000-0000-4000-8000-00000000000b','B shared recipe',true);
insert into public.daily_logs(id,user_id,log_date) values('ab000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','2026-01-01');
insert into public.goal_plans(id,user_id,primary_goal) values('ac000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','maintain');
insert into public.connected_accounts(id,user_id,provider) values('ad000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','garmin');
-- Since 20261203130000 only the server's functions write goal_events, so A's honest history
-- row is seeded here and the two forged ones are judged twice below: as A, who is refused the
-- table outright, and as the fixture owner, where the owner reference itself has to answer.
insert into public.goal_events(id,user_id,goal_plan_id,event_type) values('ae000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','ac000000-0000-4000-8000-000000000001','updated');
-- A's own parents
insert into public.meals(id,user_id,meal_type,name) values('a9000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','lunch','A lunch');
insert into public.recipes(id,user_id,name) values('aa000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','A recipe');
insert into public.workout_sessions(id,user_id,title) values('a1000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','A session');
insert into public.grocery_lists(id,user_id) values('a4000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a');
insert into public.coach_conversations(id,user_id) values('a6000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a'),('a6000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-00000000000a');
insert into public.coach_messages(id,conversation_id,role) values('a7000000-0000-4000-8000-000000000001','a6000000-0000-4000-8000-000000000001','user');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"a0000000-0000-4000-8000-00000000000a","role":"authenticated"}', true) \gset

-- legitimate children work as A
insert into public.workout_exercises(id,user_id,workout_session_id,name,position) values('a2000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','a1000000-0000-4000-8000-000000000001','A ex',0);
insert into public.workout_sets(id,user_id,workout_session_id,workout_exercise_id,set_number) values('a3000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','a1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',1);
insert into public.grocery_items(id,user_id,grocery_list_id,name) values('a5000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','a4000000-0000-4000-8000-000000000001','A milk');
insert into public.coach_uploaded_artifacts(id,user_id,conversation_id,message_id,attachment_id,file_name,media_type,kind) values('a8000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','a6000000-0000-4000-8000-000000000001','a7000000-0000-4000-8000-000000000001','ok','f.txt','text/plain','text');

insert into public.meal_items(id,meal_id,custom_name,calories) values('a9100000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-000000000001','A rice',200);
insert into public.recipe_ingredients(id,recipe_id,custom_name,amount) values('aa100000-0000-4000-8000-000000000001','aa000000-0000-4000-8000-000000000001','A flour',1);
insert into public.coach_messages(id,conversation_id,role) values('a7000000-0000-4000-8000-000000000009','a6000000-0000-4000-8000-000000000001','assistant');

-- honest writes on the five references: A's rows under A's own parents, and a recipe B shares publicly
insert into public.meals(id,user_id,daily_log_id,meal_type,name) values('a9000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-00000000000a','ab000000-0000-4000-8000-000000000001','dinner','A dinner');
update public.meals set daily_log_id='ab000000-0000-4000-8000-000000000001' where id='a9000000-0000-4000-8000-000000000001';
insert into public.daily_goal_contexts(id,user_id,goal_plan_id,context_date,targets_jsonb,totals_jsonb,remaining_jsonb) values('af000000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','ac000000-0000-4000-8000-000000000001','2026-01-01','{}','{}','{}');
insert into public.integration_daily_summaries(id,user_id,connected_account_id,provider,summary_date) values('a1100000-0000-4000-8000-000000000001','a0000000-0000-4000-8000-00000000000a','ad000000-0000-4000-8000-000000000001','garmin','2026-01-01');
insert into public.grocery_items(id,user_id,grocery_list_id,name,source_recipe_id) values
 ('a5000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-00000000000a','a4000000-0000-4000-8000-000000000001','A flour','aa000000-0000-4000-8000-000000000001'),
 ('a5000000-0000-4000-8000-000000000003','a0000000-0000-4000-8000-00000000000a','a4000000-0000-4000-8000-000000000001','A shared sugar','ba000000-0000-4000-8000-000000000002');
update public.grocery_items set source_recipe_id='ba000000-0000-4000-8000-000000000002' where id='a5000000-0000-4000-8000-000000000002';
update public.grocery_items set source_recipe_id='aa000000-0000-4000-8000-000000000001' where id='a5000000-0000-4000-8000-000000000002';

create temp table results(label text, outcome text);
grant all on results to authenticated;
do $$
declare
  attempt record;
begin
  for attempt in select * from (values
    ('exercise: A user_id, B session', '23503', $q$insert into public.workout_exercises(user_id,workout_session_id,name,position) values('a0000000-0000-4000-8000-00000000000a','b1000000-0000-4000-8000-000000000001','forged',5)$q$),
    ('exercise: B user_id (RLS)', '42501', $q$insert into public.workout_exercises(user_id,workout_session_id,name,position) values('b0000000-0000-4000-8000-00000000000b','b1000000-0000-4000-8000-000000000001','forged',6)$q$),
    ('set: A user_id, B exercise', '23503', $q$insert into public.workout_sets(user_id,workout_session_id,workout_exercise_id,set_number) values('a0000000-0000-4000-8000-00000000000a','b1000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001',9)$q$),
    ('set: A session mixed with B exercise', '23503', $q$insert into public.workout_sets(user_id,workout_session_id,workout_exercise_id,set_number) values('a0000000-0000-4000-8000-00000000000a','a1000000-0000-4000-8000-000000000001','b2000000-0000-4000-8000-000000000001',9)$q$),
    ('set: A set repointed to B exercise (update)', '23503', $q$update public.workout_sets set set_number=77, workout_exercise_id='b2000000-0000-4000-8000-000000000001', workout_session_id='b1000000-0000-4000-8000-000000000001' where id='a3000000-0000-4000-8000-000000000001'$q$),
    ('grocery item: A user_id, B list', '23503', $q$insert into public.grocery_items(user_id,grocery_list_id,name) values('a0000000-0000-4000-8000-00000000000a','b4000000-0000-4000-8000-000000000001','forged')$q$),
    ('grocery item: A item repointed to B list (update)', '23503', $q$update public.grocery_items set grocery_list_id='b4000000-0000-4000-8000-000000000001' where id='a5000000-0000-4000-8000-000000000001'$q$),
    ('artifact: A user_id, B conversation', '23503', $q$insert into public.coach_uploaded_artifacts(user_id,conversation_id,attachment_id,file_name,media_type,kind) values('a0000000-0000-4000-8000-00000000000a','b6000000-0000-4000-8000-000000000001','f1','f.txt','text/plain','text')$q$),
    ('artifact: A conv + B message', '23503', $q$insert into public.coach_uploaded_artifacts(user_id,conversation_id,message_id,attachment_id,file_name,media_type,kind) values('a0000000-0000-4000-8000-00000000000a','a6000000-0000-4000-8000-000000000001','b7000000-0000-4000-8000-000000000001','f2','f.txt','text/plain','text')$q$),
    ('artifact: A conv2 + message from A conv1', '23503', $q$insert into public.coach_uploaded_artifacts(user_id,conversation_id,message_id,attachment_id,file_name,media_type,kind) values('a0000000-0000-4000-8000-00000000000a','a6000000-0000-4000-8000-000000000002','a7000000-0000-4000-8000-000000000001','f3','f.txt','text/plain','text')$q$),
    ('message: A message in B conversation', '42501', $q$insert into public.coach_messages(conversation_id,role) values('b6000000-0000-4000-8000-000000000001','user')$q$),
    ('message: A message repointed to B conversation (update)', '42501', $q$update public.coach_messages set conversation_id='b6000000-0000-4000-8000-000000000001' where id='a7000000-0000-4000-8000-000000000009'$q$),
    ('meal item: A item in B meal', '42501', $q$insert into public.meal_items(meal_id,custom_name,calories) values('b9000000-0000-4000-8000-000000000001','forged',1)$q$),
    ('meal item: A item repointed to B meal (update)', '42501', $q$update public.meal_items set meal_id='b9000000-0000-4000-8000-000000000001' where id='a9100000-0000-4000-8000-000000000001'$q$),
    ('ingredient: A ingredient in B recipe', '42501', $q$insert into public.recipe_ingredients(recipe_id,custom_name,amount) values('ba000000-0000-4000-8000-000000000001','forged',1)$q$),
    ('ingredient: A ingredient repointed to B recipe (update)', '42501', $q$update public.recipe_ingredients set recipe_id='ba000000-0000-4000-8000-000000000001' where id='aa100000-0000-4000-8000-000000000001'$q$),
    ('artifact: message without conversation', '23514', $q$insert into public.coach_uploaded_artifacts(user_id,message_id,attachment_id,file_name,media_type,kind) values('a0000000-0000-4000-8000-00000000000a','a7000000-0000-4000-8000-000000000001','f4','f.txt','text/plain','text')$q$),
    -- Each row below is valid in every other respect (own user_id, allowed values, free unique keys),
    -- so the only thing wrong with it is the parent that belongs to B.
    ('meal: A meal in B daily log', '23503', $q$insert into public.meals(user_id,daily_log_id,meal_type,name) values('a0000000-0000-4000-8000-00000000000a','bb000000-0000-4000-8000-000000000001','snack','forged')$q$),
    ('meal: A meal repointed to B daily log (update)', '23503', $q$update public.meals set daily_log_id='bb000000-0000-4000-8000-000000000001' where id='a9000000-0000-4000-8000-000000000002'$q$),
    ('goal event: A event on B plan', '42501', $q$insert into public.goal_events(user_id,goal_plan_id,event_type) values('a0000000-0000-4000-8000-00000000000a','bc000000-0000-4000-8000-000000000001','updated')$q$),
    ('goal event: A event repointed to B plan (update)', '42501', $q$update public.goal_events set goal_plan_id='bc000000-0000-4000-8000-000000000001' where id='ae000000-0000-4000-8000-000000000001'$q$),
    ('goal context: A context on B plan', '23503', $q$insert into public.daily_goal_contexts(user_id,goal_plan_id,context_date,targets_jsonb,totals_jsonb,remaining_jsonb) values('a0000000-0000-4000-8000-00000000000a','bc000000-0000-4000-8000-000000000001','2026-01-02','{}','{}','{}')$q$),
    ('goal context: A context repointed to B plan (update)', '23503', $q$update public.daily_goal_contexts set goal_plan_id='bc000000-0000-4000-8000-000000000001' where id='af000000-0000-4000-8000-000000000001'$q$),
    ('integration summary: A summary on B account', '23503', $q$insert into public.integration_daily_summaries(user_id,connected_account_id,provider,summary_date) values('a0000000-0000-4000-8000-00000000000a','bd000000-0000-4000-8000-000000000001','healthkit','2026-01-02')$q$),
    ('integration summary: A summary repointed to B account (update)', '23503', $q$update public.integration_daily_summaries set connected_account_id='bd000000-0000-4000-8000-000000000001' where id='a1100000-0000-4000-8000-000000000001'$q$),
    ('grocery item: A item sourced from B private recipe', '23503', $q$insert into public.grocery_items(user_id,grocery_list_id,name,source_recipe_id) values('a0000000-0000-4000-8000-00000000000a','a4000000-0000-4000-8000-000000000001','forged source','ba000000-0000-4000-8000-000000000001')$q$),
    ('grocery item: A item re-sourced to B private recipe (update)', '23503', $q$update public.grocery_items set source_recipe_id='ba000000-0000-4000-8000-000000000001' where id='a5000000-0000-4000-8000-000000000002'$q$),
    -- An id that matches no recipe must fail the same way, so the error cannot be used to learn which ids exist.
    ('grocery item: A item sourced from a recipe that does not exist', '23503', $q$insert into public.grocery_items(user_id,grocery_list_id,name,source_recipe_id) values('a0000000-0000-4000-8000-00000000000a','a4000000-0000-4000-8000-000000000001','missing source','ffffffff-0000-4000-8000-000000000001')$q$)
  ) as t(label,expected,stmt) loop
    begin
      execute attempt.stmt;
      insert into results values (attempt.label,'ACCEPTED');
    exception when others then
      insert into results values (attempt.label, case when sqlstate = attempt.expected then 'rejected' else 'rejected for the wrong reason: '||sqlstate||' '||sqlerrm end);
    end;
  end loop;
end $$;
do $$ declare bad text; begin
  select string_agg(label || ' -> ' || outcome, E'\n') into bad from results where outcome <> 'rejected';
  if bad is not null then raise exception E'forged child not rejected as expected:\n%', bad; end if;
end $$;
-- Naming B as the row's owner must not turn the recipe rule into a lookup: B's private
-- recipe and an id that matches nothing get the same answer, so A learns neither that a
-- recipe exists nor whose it is.
do $$
declare
  probe record;
  recipe text;
  answers text[];
begin
  for probe in select * from (values
    ('insert', $q$insert into public.grocery_items(user_id,grocery_list_id,name,source_recipe_id) values('b0000000-0000-4000-8000-00000000000b','b4000000-0000-4000-8000-000000000001','probe',%L)$q$),
    ('update', $q$update public.grocery_items set user_id='b0000000-0000-4000-8000-00000000000b', source_recipe_id=%L where id='a5000000-0000-4000-8000-000000000001'$q$)
  ) as t(write,stmt) loop
    answers := '{}';
    foreach recipe in array array['ba000000-0000-4000-8000-000000000001','ffffffff-0000-4000-8000-000000000001'] loop
      begin
        execute format(probe.stmt, recipe);
        answers := answers || 'ACCEPTED'::text;
      exception when others then
        answers := answers || (sqlstate || ' ' || sqlerrm);
      end;
    end loop;
    if answers[1] is distinct from answers[2] or answers[1] not like '23503 %' then
      raise exception E'the % that names B as owner tells B''s private recipe from a missing one:\n  private: %\n  missing: %', probe.write, answers[1], answers[2];
    end if;
  end loop;
end $$;
reset role;
-- The owner reference on goal_events, asked without the table privilege in the way: the same
-- two forged rows written by the fixture owner, and the same plan asked for through the
-- server's function, which must not adopt B's plan for A.
do $$
declare
  attempt record;
  named text;
  b_plan jsonb := (select to_jsonb(g) from public.goal_plans g where id='bc000000-0000-4000-8000-000000000001');
begin
  for attempt in select * from (values
    ('goal event: A event on B plan', $q$insert into public.goal_events(user_id,goal_plan_id,event_type) values('a0000000-0000-4000-8000-00000000000a','bc000000-0000-4000-8000-000000000001','updated')$q$),
    ('goal event: A event repointed to B plan (update)', $q$update public.goal_events set goal_plan_id='bc000000-0000-4000-8000-000000000001' where id='ae000000-0000-4000-8000-000000000001'$q$)
  ) as t(label,stmt) loop
    begin
      execute attempt.stmt;
      raise exception '% was accepted from the fixture owner', attempt.label;
    exception when foreign_key_violation then
      get stacked diagnostics named = constraint_name;
      if named <> 'goal_events_goal_plan_owner_fk' then raise; end if;
    end;
  end loop;
  begin
    perform public.save_goal_with_history('a0000000-0000-4000-8000-00000000000a',
      '{"id":"bc000000-0000-4000-8000-000000000001","primaryGoal":"maintain","goalReason":"forged","proteinStrategy":"standard","trainingPriority":"general","calorieFloor":1200,"calorieCeiling":7000,"macroTargets":{"calories":2000,"protein":150,"carbs":250,"fat":65},"adaptationPolicy":"conservative","status":"paused"}',
      public.goal_target_state('a0000000-0000-4000-8000-00000000000a'), false, 'forged', gen_random_uuid());
    raise exception 'save_goal_with_history wrote B''s plan for A';
  exception when raise_exception then
    if sqlerrm <> 'Goal unavailable' then raise; end if;
  end;
  if (select to_jsonb(g) from public.goal_plans g where id='bc000000-0000-4000-8000-000000000001') is distinct from b_plan
      or b_plan->>'user_id' <> 'b0000000-0000-4000-8000-00000000000b'
    then raise exception 'B plan changed'; end if;
end $$;
-- B's children untouched, B session has exactly its own rows
do $$ begin
  if (select count(*) from public.workout_exercises where workout_session_id='b1000000-0000-4000-8000-000000000001')<>1
   or (select count(*) from public.grocery_items where grocery_list_id='b4000000-0000-4000-8000-000000000001')<>1 then raise exception 'B children changed'; end if;
end $$;
-- The five references still point where the honest writes left them, and nothing of A's hangs off B's parents.
do $$ begin
  if exists(select from public.meals where user_id='a0000000-0000-4000-8000-00000000000a' and daily_log_id='bb000000-0000-4000-8000-000000000001')
   or exists(select from public.goal_events where user_id='a0000000-0000-4000-8000-00000000000a' and goal_plan_id='bc000000-0000-4000-8000-000000000001')
   or exists(select from public.daily_goal_contexts where user_id='a0000000-0000-4000-8000-00000000000a' and goal_plan_id='bc000000-0000-4000-8000-000000000001')
   or exists(select from public.integration_daily_summaries where user_id='a0000000-0000-4000-8000-00000000000a' and connected_account_id='bd000000-0000-4000-8000-000000000001')
   or exists(select from public.grocery_items where user_id='a0000000-0000-4000-8000-00000000000a' and source_recipe_id='ba000000-0000-4000-8000-000000000001')
   then raise exception 'A row references a parent that belongs to B'; end if;
  if (select count(*) from public.meals where daily_log_id='ab000000-0000-4000-8000-000000000001')<>2
   or (select goal_plan_id from public.goal_events where id='ae000000-0000-4000-8000-000000000001') is distinct from 'ac000000-0000-4000-8000-000000000001'
   or (select goal_plan_id from public.daily_goal_contexts where id='af000000-0000-4000-8000-000000000001') is distinct from 'ac000000-0000-4000-8000-000000000001'
   or (select connected_account_id from public.integration_daily_summaries where id='a1100000-0000-4000-8000-000000000001') is distinct from 'ad000000-0000-4000-8000-000000000001'
   or (select source_recipe_id from public.grocery_items where id='a5000000-0000-4000-8000-000000000003') is distinct from 'ba000000-0000-4000-8000-000000000002'
   then raise exception 'an honest reference was lost'; end if;
end $$;
-- A stored row from before the rule keeps working: an edit that leaves the recipe reference alone is not re-checked.
set local session_replication_role = replica;
insert into public.grocery_items(id,user_id,grocery_list_id,name,source_recipe_id) values('a5000000-0000-4000-8000-000000000009','a0000000-0000-4000-8000-00000000000a','a4000000-0000-4000-8000-000000000001','legacy','ba000000-0000-4000-8000-000000000001');
set local session_replication_role = origin;
update public.grocery_items set checked=true, source_recipe_id='ba000000-0000-4000-8000-000000000001' where id='a5000000-0000-4000-8000-000000000009';
delete from public.grocery_items where id='a5000000-0000-4000-8000-000000000009';
-- Deleting a parent acts on the owner's children exactly as the single-column keys did, and on nobody else's.
delete from public.daily_logs where id='ab000000-0000-4000-8000-000000000001';
delete from public.goal_plans where id='ac000000-0000-4000-8000-000000000001';
delete from public.connected_accounts where id='ad000000-0000-4000-8000-000000000001';
delete from public.recipes where id='ba000000-0000-4000-8000-000000000002';
do $$ begin
  if exists(select from public.meals where id in ('a9000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-000000000002'))
    then raise exception 'meals did not cascade with their daily log'; end if;
  if not exists(select from public.goal_events where id='ae000000-0000-4000-8000-000000000001' and goal_plan_id is null and user_id='a0000000-0000-4000-8000-00000000000a')
   or not exists(select from public.daily_goal_contexts where id='af000000-0000-4000-8000-000000000001' and goal_plan_id is null and user_id='a0000000-0000-4000-8000-00000000000a')
   or not exists(select from public.integration_daily_summaries where id='a1100000-0000-4000-8000-000000000001' and connected_account_id is null and user_id='a0000000-0000-4000-8000-00000000000a')
   or not exists(select from public.grocery_items where id='a5000000-0000-4000-8000-000000000003' and source_recipe_id is null)
    then raise exception 'a deleted parent did not detach its child with the owner kept'; end if;
  if not exists(select from public.daily_logs where id='bb000000-0000-4000-8000-000000000001')
   or not exists(select from public.goal_plans where id='bc000000-0000-4000-8000-000000000001')
   or not exists(select from public.connected_accounts where id='bd000000-0000-4000-8000-000000000001')
   or not exists(select from public.meals where id='b9000000-0000-4000-8000-000000000001')
    then raise exception 'B row affected by A parent delete'; end if;
end $$;
-- deleting A's parents does not touch B
delete from public.workout_sessions where id='a1000000-0000-4000-8000-000000000001';
delete from public.grocery_lists where id='a4000000-0000-4000-8000-000000000001';
delete from public.coach_conversations where id='a6000000-0000-4000-8000-000000000001';
do $$ begin
  if (select count(*) from public.workout_sets where user_id='a0000000-0000-4000-8000-00000000000a')<>0 then raise exception 'A children not cascaded'; end if;
  if not exists(select from public.workout_sets where id='b3000000-0000-4000-8000-000000000001')
   or not exists(select from public.grocery_items where id='b5000000-0000-4000-8000-000000000001')
   or not exists(select from public.workout_exercises where id='b2000000-0000-4000-8000-000000000001')
   or not exists(select from public.coach_messages where id='b7000000-0000-4000-8000-000000000001') then raise exception 'B child affected by A parent delete'; end if;
  if not exists(select from public.coach_uploaded_artifacts where id='a8000000-0000-4000-8000-000000000001' and conversation_id is null and message_id is null) then raise exception 'A artifact not detached'; end if;
end $$;
rollback;
