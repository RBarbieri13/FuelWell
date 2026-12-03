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
    ('artifact: message without conversation', '23514', $q$insert into public.coach_uploaded_artifacts(user_id,message_id,attachment_id,file_name,media_type,kind) values('a0000000-0000-4000-8000-00000000000a','a7000000-0000-4000-8000-000000000001','f4','f.txt','text/plain','text')$q$)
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
reset role;
-- B's children untouched, B session has exactly its own rows
do $$ begin
  if (select count(*) from public.workout_exercises where workout_session_id='b1000000-0000-4000-8000-000000000001')<>1
   or (select count(*) from public.grocery_items where grocery_list_id='b4000000-0000-4000-8000-000000000001')<>1 then raise exception 'B children changed'; end if;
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
