-- All restoration records originate in the commit that changed the owner's rows.
BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid();
  conversation uuid := gen_random_uuid();
  meal uuid := gen_random_uuid();
  session uuid := gen_random_uuid();
  exercise uuid := gen_random_uuid();
  list_id uuid := gen_random_uuid();
  item_id uuid := gen_random_uuid();
  added_id uuid := gen_random_uuid();
  rev uuid;
  receipt jsonb;
  change jsonb;
  inverse jsonb;
  tool text;
  before_rows jsonb;
  after_rows jsonb;
BEGIN
  INSERT INTO auth.users(id,email) VALUES(owner_id,'coach-undo@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conversation,owner_id);
  INSERT INTO public.meals(id,user_id,name,meal_type,photo_url) VALUES(meal,owner_id,'Lunch','lunch','fixture-photo');
  INSERT INTO public.meal_items(meal_id,custom_name,servings,calories) VALUES(meal,'Oats',1.5,231);
  INSERT INTO public.workout_sessions(id,user_id,title,idempotency_key,notes) VALUES(session,owner_id,'Circuit','w','session-notes');
  INSERT INTO public.workout_exercises(id,user_id,workout_session_id,name,position,rest_seconds)
    VALUES(exercise,owner_id,session,'Curl',1,60);
  INSERT INTO public.workout_sets(user_id,workout_session_id,workout_exercise_id,set_number,reps,weight_kg,notes)
    VALUES(owner_id,session,exercise,1,12,6,'set-notes');
  INSERT INTO public.activity_entries(user_id,activity_type,idempotency_key,metadata,steps)
    VALUES(owner_id,'walking','a','{"label":"session"}',100);
  INSERT INTO public.grocery_lists(id,user_id) VALUES(list_id,owner_id);
  INSERT INTO public.grocery_items(id,user_id,grocery_list_id,name,category,notes,position)
    VALUES(item_id,owner_id,list_id,'Oats','Pantry','{"source":"Morning oats","servingSize":"70g","classification":"Grain","vitaminBenefit":"Fibre"}',2);
  FOR tool,change,inverse IN SELECT * FROM (VALUES
    ('delete_meal',jsonb_build_object('kind','remove_meal','mealId',meal),jsonb_build_object('kind','add_meal','meal',jsonb_build_object('id',meal))),
    ('delete_workout','{"kind":"remove_workout","workoutId":"w"}'::jsonb,'{"kind":"add_workout","workout":{"id":"w"}}'::jsonb),
    ('delete_workout','{"kind":"remove_workout","workoutId":"a","source":"manual_activity"}'::jsonb,'{"kind":"add_workout","workout":{"id":"a"}}'::jsonb),
    ('clear_grocery_list','{"kind":"set_grocery","items":[]}'::jsonb,'{"kind":"set_grocery","items":[{"name":"Oats"}]}'::jsonb),
    ('add_grocery_item','{"kind":"set_grocery","items":[]}'::jsonb,'{"kind":"set_grocery","items":[{"name":"Oats"}]}'::jsonb)
  ) t(tool,change,inverse) LOOP
    SELECT revision INTO STRICT rev FROM public.coach_action_revisions WHERE user_id=owner_id;
    before_rows := public.coach_original_rows(owner_id,current_date,change);
    IF tool='add_grocery_item' THEN
      PERFORM public.save_coach_grocery_change(owner_id,conversation,current_date,rev,tool,
        jsonb_build_array(jsonb_build_object('id',item_id,'name','Oats','checked',true,'quantity_text','70 g'),
          jsonb_build_object('id',added_id,'name','Milk','checked',false,'quantity_text','1 carton')),inverse,'grocery edit');
      IF NOT EXISTS (SELECT FROM public.grocery_items WHERE id=item_id AND checked AND category='Pantry'
        AND notes::jsonb @> '{"source":"Morning oats","servingSize":"70g","classification":"Grain","vitaminBenefit":"Fibre"}') THEN
        RAISE EXCEPTION 'Coach change lost original recipe metadata';
      END IF;
    ELSIF public.commit_coach_confirmation(owner_id,conversation,tool,gen_random_uuid()::text,now()+interval '1 minute',
      current_date,rev,change||jsonb_build_object('label','fixture action','inverse',inverse),NULL,false)<>'saved' THEN
      RAISE EXCEPTION 'Failed original action %',tool;
    END IF;
    SELECT revision INTO STRICT rev FROM public.coach_action_revisions WHERE user_id=owner_id;
    receipt := public.read_coach_undo(owner_id,conversation,rev);
    IF receipt IS NULL OR receipt->'inverse' IS DISTINCT FROM inverse THEN RAISE EXCEPTION 'Missing inverse %',tool; END IF;
    IF public.read_coach_undo(owner_id,gen_random_uuid(),rev) IS NOT NULL THEN RAISE EXCEPTION 'Wrong conversation'; END IF;
    IF public.commit_coach_confirmation(owner_id,conversation,'undo_last_action',gen_random_uuid()::text,now()+interval '1 minute',
      current_date,rev,inverse||jsonb_build_object('receiptId',receipt->>'id'),NULL,false)<>'saved' THEN
      RAISE EXCEPTION 'Restore failed %',tool;
    END IF;
    after_rows := public.coach_original_rows(owner_id,current_date,change);
    IF before_rows IS DISTINCT FROM after_rows THEN RAISE EXCEPTION 'Restore lost source data for %',tool; END IF;
    IF EXISTS (SELECT FROM public.coach_undo_receipts WHERE user_id=owner_id) THEN RAISE EXCEPTION 'Receipt still available'; END IF;
  END LOOP;
  SELECT revision INTO STRICT rev FROM public.coach_action_revisions WHERE user_id=owner_id;
  PERFORM public.remember_coach_undo(owner_id,conversation,current_date,rev,'expiry test',inverse,before_rows);
  UPDATE public.coach_undo_receipts SET expires_at=now()-interval '1 second' WHERE user_id=owner_id;
  IF public.read_coach_undo(owner_id,conversation,rev) IS NOT NULL THEN RAISE EXCEPTION 'Expired undo available'; END IF;
  PERFORM public.remember_coach_undo(owner_id,conversation,current_date,rev,'edit test',inverse,before_rows);
  UPDATE public.grocery_items SET name='Milk' WHERE id=item_id;
  IF EXISTS (SELECT FROM public.coach_undo_receipts WHERE user_id=owner_id) THEN RAISE EXCEPTION 'Stale receipt retained'; END IF;
  DELETE FROM public.grocery_lists WHERE id=list_id;
  SELECT revision INTO STRICT rev FROM public.coach_action_revisions WHERE user_id=owner_id;
  inverse := '{"kind":"set_grocery","items":[]}'::jsonb;
  PERFORM public.save_coach_grocery_change(owner_id,conversation,current_date,rev,'add_grocery_item',
    jsonb_build_array(jsonb_build_object('id',added_id,'name','Milk','checked',false,'quantity_text','1 carton')),inverse,'first grocery');
  SELECT revision INTO STRICT rev FROM public.coach_action_revisions WHERE user_id=owner_id;
  receipt := public.read_coach_undo(owner_id,conversation,rev);
  PERFORM public.commit_coach_confirmation(owner_id,conversation,'undo_last_action',gen_random_uuid()::text,now()+interval '1 minute',
    current_date,rev,inverse||jsonb_build_object('receiptId',receipt->>'id'),NULL,false);
  IF EXISTS (SELECT FROM public.grocery_lists WHERE user_id=owner_id) THEN RAISE EXCEPTION 'New list survived undo'; END IF;
  IF has_table_privilege('authenticated','public.coach_undo_receipts','select,insert,update,delete') OR
    has_function_privilege('authenticated','public.read_coach_undo(uuid,uuid,uuid)','execute') THEN
    RAISE EXCEPTION 'Client access to Coach undo receipts'; END IF;
  IF (SELECT calories_consumed FROM public.daily_logs WHERE user_id=owner_id AND log_date=current_date)<>231 THEN
    RAISE EXCEPTION 'Nutrition totals not restored'; END IF;
END;
$$;
ROLLBACK;
