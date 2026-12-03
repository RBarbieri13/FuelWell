-- Apply to the disposable migration fixture. Each check rolls back with it.
-- A confirmed meal edit stores the source resolved for it with the new numbers, undo puts
-- the earlier source back, and a used card can be matched to the audit row of its first use.
BEGIN;
DO $$
DECLARE
  owner_id uuid := gen_random_uuid();
  conversation uuid := gen_random_uuid();
  meal uuid := gen_random_uuid();
  bowl uuid := gen_random_uuid();
  salad uuid := gen_random_uuid();
  bread uuid := gen_random_uuid();
  revision_now uuid;
  undo jsonb;
  edit jsonb;
BEGIN
  INSERT INTO auth.users(id,email) VALUES(owner_id,'edited-meal-source@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conversation,owner_id);
  INSERT INTO public.meals(id,user_id,name,meal_type) VALUES(meal,owner_id,'Chicken rice bowl','lunch');
  INSERT INTO public.meal_items(id,meal_id,custom_name,servings,calories,protein,carbs,fat,nutrition_source) VALUES
    (bowl,meal,'Chicken rice bowl',1,520,40,55,12,'food_database'),
    (salad,meal,'Side salad',1,80,2,8,4,NULL),
    (bread,meal,'Bread',1,120,4,22,2,'recipe_database');
  -- The bowl and the salad carry the resolved source; the bread carries none and keeps its own.
  edit := jsonb_build_object('kind','update_meal','mealId',meal,'label','editing the meal',
    'meal',jsonb_build_object('name','Chicken rice bowl','mealType','lunch','items',jsonb_build_array(
      jsonb_build_object('id',bowl,'name','Chicken rice bowl','servings',1,'calories',900,'protein',40,'carbs',55,'fat',12,'nutritionSource','photo_estimate'),
      jsonb_build_object('id',salad,'name','Side salad','servings',1,'calories',80,'protein',2,'carbs',8,'fat',4,'nutritionSource','photo_estimate'),
      jsonb_build_object('id',bread,'name','Bread','servings',1,'calories',120,'protein',4,'carbs',22,'fat',2))),
    'inverse',jsonb_build_object('kind','update_meal','mealId',meal,
      'meal',jsonb_build_object('name','Chicken rice bowl','mealType','lunch','items',jsonb_build_array(
        jsonb_build_object('id',bowl,'name','Chicken rice bowl','servings',1,'calories',520,'protein',40,'carbs',55,'fat',12,'nutritionSource','food_database'),
        jsonb_build_object('id',salad,'name','Side salad','servings',1,'calories',80,'protein',2,'carbs',8,'fat',4),
        jsonb_build_object('id',bread,'name','Bread','servings',1,'calories',120,'protein',4,'carbs',22,'fat',2,'nutritionSource','recipe_database')))));
  SELECT revision INTO STRICT revision_now FROM public.coach_action_revisions WHERE user_id=owner_id;
  IF public.commit_coach_confirmation_in_zone(owner_id,conversation,'edit_meal','edited-source-1',now()+interval '1 minute',
    current_date,revision_now,edit,NULL,false,'UTC') <> 'saved' THEN RAISE EXCEPTION 'Edit was not saved'; END IF;
  IF (SELECT calories::int||':'||nutrition_source FROM public.meal_items WHERE id=bowl) <> '900:photo_estimate'
    OR (SELECT nutrition_source FROM public.meal_items WHERE id=salad) IS DISTINCT FROM 'photo_estimate'
    OR (SELECT nutrition_source FROM public.meal_items WHERE id=bread) IS DISTINCT FROM 'recipe_database' THEN
    RAISE EXCEPTION 'The edited items do not carry the resolved source';
  END IF;
  -- The undo receipt is stored against the revision the whole transaction ended on.
  SELECT revision INTO STRICT revision_now FROM public.coach_action_revisions WHERE user_id=owner_id;
  undo := public.read_coach_undo(owner_id,conversation,revision_now);
  IF undo IS NULL OR undo->'inverse'->>'kind' <> 'update_meal' THEN
    RAISE EXCEPTION 'The undo receipt does not match the final revision';
  END IF;
  -- The use and the audit row of its outcome share one timestamp, which is how a retry of
  -- a used card is told what the first use did.
  IF (SELECT count(*) FROM public.coach_audit a JOIN public.coach_confirmation_uses u ON u.user_id=a.user_id AND a.ts=u.consumed_at
      WHERE u.nonce_hash='edited-source-1' AND a.tool='edit_meal' AND a.result_summary='mutation-saved') <> 1 THEN
    RAISE EXCEPTION 'A saved card cannot be matched to its audit row';
  END IF;
  IF public.commit_coach_confirmation_in_zone(owner_id,conversation,'undo_last_action','edited-source-2',now()+interval '1 minute',
    current_date,revision_now,undo->'inverse',NULL,false,'UTC') <> 'saved' THEN RAISE EXCEPTION 'Undo was not saved'; END IF;
  IF (SELECT calories::int||':'||nutrition_source FROM public.meal_items WHERE id=bowl) <> '520:food_database'
    OR (SELECT nutrition_source FROM public.meal_items WHERE id=salad) IS NOT NULL
    OR (SELECT nutrition_source FROM public.meal_items WHERE id=bread) IS DISTINCT FROM 'recipe_database' THEN
    RAISE EXCEPTION 'Undo did not restore the earlier sources';
  END IF;
  IF public.commit_coach_confirmation_in_zone(owner_id,conversation,'delete_meal','edited-source-3',now()+interval '1 minute',
    current_date,revision_now,NULL,NULL,true,'UTC') <> 'cancelled' THEN RAISE EXCEPTION 'Cancel was not recorded'; END IF;
  IF (SELECT count(*) FROM public.coach_audit a JOIN public.coach_confirmation_uses u ON u.user_id=a.user_id AND a.ts=u.consumed_at
      WHERE u.nonce_hash='edited-source-3' AND a.tool='delete_meal' AND a.result_summary='cancelled-confirmation') <> 1 THEN
    RAISE EXCEPTION 'A cancelled card cannot be matched to its audit row';
  END IF;
  IF has_function_privilege('authenticated',
      'public.commit_coach_confirmation_in_zone(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean,text)','execute')
    OR has_function_privilege('anon',
      'public.commit_coach_confirmation_in_zone(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean,text)','execute') THEN
    RAISE EXCEPTION 'Untrusted function access';
  END IF;
END;
$$;
ROLLBACK;
