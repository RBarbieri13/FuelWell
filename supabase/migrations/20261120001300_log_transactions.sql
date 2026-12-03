-- Reject a stale snapshot before changing any rows. The marker and domain rows
-- commit together. A repeated request can acknowledge its original transaction.
CREATE TABLE public.log_write_receipts (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  request_id uuid NOT NULL,
  payload_hash text NOT NULL,
  revision uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,request_id)
);
ALTER TABLE public.log_write_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.log_write_receipts FROM PUBLIC,anon,authenticated;
CREATE INDEX log_write_receipts_created ON public.log_write_receipts(created_at);

CREATE FUNCTION public.apply_log_change(
  p_owner uuid,p_day date,p_zone text,p_kind text,p_value jsonb,p_revision uuid,p_request uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  current_revision uuid;
  previous public.log_write_receipts%ROWTYPE;
  fingerprint text := md5(jsonb_build_array(p_day,p_zone,p_kind,p_value)::text);
  parent uuid;
  entry_id uuid;
  item jsonb;
  pos integer;
  set_count integer;
  exercise_id uuid;
  row_key text;
  window_start timestamptz := p_day::timestamp AT TIME ZONE p_zone;
  window_end timestamptz := (p_day+1)::timestamp AT TIME ZONE p_zone;
BEGIN
  IF p_owner IS NULL OR (auth.uid() IS DISTINCT FROM p_owner AND coalesce(auth.jwt()->>'role','') <> 'service_role') THEN
    RAISE EXCEPTION 'Account changed' USING ERRCODE='42501';
  END IF;
  SELECT revision INTO STRICT current_revision FROM public.coach_action_revisions WHERE user_id=p_owner FOR UPDATE;
  SELECT * INTO previous FROM public.log_write_receipts WHERE user_id=p_owner AND request_id=p_request;
  IF FOUND THEN
    IF previous.payload_hash <> fingerprint THEN RAISE EXCEPTION 'Request changed' USING ERRCODE='40001'; END IF;
    RETURN previous.revision;
  END IF;
  IF p_revision IS NOT NULL AND p_revision <> current_revision THEN
    RAISE EXCEPTION 'Saved data changed. Refresh and retry.' USING ERRCODE='40001';
  END IF;
  IF p_kind IN ('save_meal','patch_meal_item','delete_meal') THEN
    INSERT INTO public.daily_logs(user_id,log_date) VALUES(p_owner,p_day)
      ON CONFLICT(user_id,log_date) DO UPDATE SET updated_at=now() RETURNING id INTO parent;
    entry_id := (CASE WHEN p_kind='save_meal' THEN p_value->>'id' ELSE p_value->>'mealId' END)::uuid;
    IF p_kind='save_meal' THEN
      IF (p_value->>'loggedAt')::timestamptz < window_start OR (p_value->>'loggedAt')::timestamptz >= window_end
        OR jsonb_typeof(p_value->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(p_value->'items')>100 THEN
        RAISE EXCEPTION 'Invalid meal or log date';
      END IF;
      INSERT INTO public.meals(id,user_id,daily_log_id,meal_type,name,logged_at)
        VALUES(entry_id,p_owner,parent,p_value->>'mealType',p_value->>'name',(p_value->>'loggedAt')::timestamptz)
        ON CONFLICT(id) DO UPDATE SET daily_log_id=excluded.daily_log_id,meal_type=excluded.meal_type,name=excluded.name,logged_at=excluded.logged_at
        WHERE meals.user_id=p_owner AND meals.logged_at>=window_start AND meals.logged_at<window_end;
      IF NOT FOUND THEN RAISE EXCEPTION 'Meal unavailable'; END IF;
      FOR item IN SELECT value FROM jsonb_array_elements(p_value->'items') LOOP
        INSERT INTO public.meal_items(id,meal_id,custom_name,servings,calories,protein,carbs,fat,nutrition_source)
          VALUES((item->>'id')::uuid,entry_id,item->>'name',(item->>'servings')::numeric,(item->>'calories')::numeric,
            (item->>'protein')::numeric,(item->>'carbs')::numeric,(item->>'fat')::numeric,item->>'nutritionSource')
          ON CONFLICT(id) DO UPDATE SET custom_name=excluded.custom_name,servings=excluded.servings,calories=excluded.calories,
            protein=excluded.protein,carbs=excluded.carbs,fat=excluded.fat,nutrition_source=coalesce(excluded.nutrition_source,meal_items.nutrition_source)
          WHERE meal_items.meal_id=entry_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Meal item unavailable'; END IF;
      END LOOP;
      DELETE FROM public.meal_items i WHERE i.meal_id=entry_id AND NOT EXISTS(
        SELECT FROM jsonb_array_elements(p_value->'items') v WHERE (v->>'id')::uuid=i.id);
    ELSIF p_kind='patch_meal_item' THEN
      item := p_value->'patch';
      UPDATE public.meal_items i SET custom_name=coalesce(item->>'name',i.custom_name),
        calories=coalesce((item->>'calories')::numeric,i.calories),protein=coalesce((item->>'protein')::numeric,i.protein),
        carbs=coalesce((item->>'carbs')::numeric,i.carbs),fat=coalesce((item->>'fat')::numeric,i.fat),
        servings=coalesce((item->>'servings')::numeric,i.servings),nutrition_source=coalesce(item->>'nutritionSource',i.nutrition_source)
        FROM public.meals m WHERE m.id=entry_id AND m.user_id=p_owner AND m.logged_at>=window_start AND m.logged_at<window_end
          AND i.id=(p_value->>'itemId')::uuid AND i.meal_id=m.id;
      IF NOT FOUND THEN RAISE EXCEPTION 'Meal item unavailable'; END IF;
    ELSE
      DELETE FROM public.meals WHERE user_id=p_owner AND id=entry_id AND logged_at>=window_start AND logged_at<window_end;
      IF NOT FOUND THEN RAISE EXCEPTION 'Meal unavailable'; END IF;
    END IF;
    UPDATE public.daily_logs SET calories_consumed=t.calories,protein_consumed=t.protein,carbs_consumed=t.carbs,
      fat_consumed=t.fat,updated_at=now() FROM (
        SELECT round(coalesce(sum(i.calories),0)) calories,coalesce(sum(i.protein),0) protein,
          coalesce(sum(i.carbs),0) carbs,coalesce(sum(i.fat),0) fat
        FROM public.meals m JOIN public.meal_items i ON i.meal_id=m.id
        WHERE m.user_id=p_owner AND m.logged_at>=window_start AND m.logged_at<window_end
      ) t WHERE daily_logs.id=parent AND daily_logs.user_id=p_owner;
  ELSIF p_kind='save_workout' AND p_value->>'source'='manual_activity' THEN
    INSERT INTO public.activity_entries(user_id,idempotency_key,activity_date,activity_type,source,started_at,duration_minutes,calories_burned,distance_meters,metadata,notes)
      VALUES(p_owner,'activity-entry:'||p_day||':'||(p_value->>'id'),p_day,p_value->>'category','manual_activity',
        (p_value->>'loggedAt')::timestamptz,(p_value->>'durationMin')::int,(p_value->>'calories')::numeric,
        (p_value->>'distanceMiles')::numeric*1609.344,jsonb_strip_nulls(jsonb_build_object('name',p_value->>'name','met',p_value->'met')),p_value->>'notes')
      ON CONFLICT(user_id,idempotency_key) DO UPDATE SET started_at=excluded.started_at,activity_type=excluded.activity_type,
        duration_minutes=excluded.duration_minutes,calories_burned=excluded.calories_burned,distance_meters=excluded.distance_meters,
        metadata=excluded.metadata,notes=excluded.notes,updated_at=now();
  ELSIF p_kind='save_workout' THEN
    row_key := 'workout-entry:'||p_day||':'||(p_value->>'id');
    INSERT INTO public.workout_sessions(user_id,idempotency_key,workout_library_id,title,status,session_date,started_at,ended_at,duration_minutes,calories_burned,source,notes)
      VALUES(p_owner,row_key,p_value->>'category',p_value->>'name','completed',p_day,(p_value->>'loggedAt')::timestamptz,
        (p_value->>'loggedAt')::timestamptz,(p_value->>'durationMin')::int,(p_value->>'calories')::numeric,coalesce(p_value->>'source','manual'),p_value->>'notes')
      ON CONFLICT(user_id,idempotency_key) DO UPDATE SET workout_library_id=excluded.workout_library_id,title=excluded.title,
        started_at=excluded.started_at,ended_at=excluded.ended_at,duration_minutes=excluded.duration_minutes,calories_burned=excluded.calories_burned,
        source=excluded.source,notes=excluded.notes,updated_at=now() RETURNING id INTO parent;
    pos := 0;
    IF jsonb_array_length(coalesce(p_value->'exercises','[]')) > 100 THEN RAISE EXCEPTION 'Too many exercises'; END IF;
    FOR item IN SELECT value FROM jsonb_array_elements(coalesce(p_value->'exercises','[]')) LOOP
      set_count := coalesce((item->>'sets')::int,0);
      IF set_count NOT BETWEEN 0 AND 100 THEN RAISE EXCEPTION 'Invalid set count'; END IF;
      INSERT INTO public.workout_exercises(user_id,workout_session_id,idempotency_key,name,position,target_sets,target_reps)
        VALUES(p_owner,parent,row_key||':exercise:'||pos,item->>'name',pos,(item->>'sets')::int,item->>'reps')
        ON CONFLICT(workout_session_id,position) DO UPDATE SET name=excluded.name,target_sets=excluded.target_sets,
          target_reps=excluded.target_reps,updated_at=now() RETURNING id INTO exercise_id;
      INSERT INTO public.workout_sets(user_id,workout_session_id,workout_exercise_id,idempotency_key,set_number,reps,weight_kg,completed,completed_at)
        SELECT p_owner,parent,exercise_id,row_key||':exercise:'||pos||':set:'||n,n,(item->>'reps')::numeric,(item->>'weightKg')::numeric,
          true,(p_value->>'loggedAt')::timestamptz FROM generate_series(1,set_count) n
        ON CONFLICT(workout_exercise_id,set_number) DO UPDATE SET reps=excluded.reps,weight_kg=excluded.weight_kg,
          completed=true,completed_at=excluded.completed_at,updated_at=now();
      DELETE FROM public.workout_sets WHERE user_id=p_owner AND workout_exercise_id=exercise_id AND set_number>set_count;
      pos := pos+1;
    END LOOP;
    DELETE FROM public.workout_exercises WHERE user_id=p_owner AND workout_session_id=parent AND position>=pos;
  ELSIF p_kind='delete_workout' THEN
    row_key := p_value->>'id';
    DELETE FROM public.workout_sessions WHERE user_id=p_owner AND session_date=p_day AND idempotency_key IN(row_key,'workout-entry:'||p_day||':'||row_key);
    IF NOT FOUND THEN
      DELETE FROM public.activity_entries WHERE user_id=p_owner AND activity_date=p_day AND idempotency_key IN(row_key,'activity-entry:'||p_day||':'||row_key);
      IF NOT FOUND THEN RAISE EXCEPTION 'Workout unavailable'; END IF;
    END IF;
  ELSIF p_kind='replace_grocery' THEN
    IF jsonb_typeof(p_value) IS DISTINCT FROM 'array' OR jsonb_array_length(p_value)>500 THEN RAISE EXCEPTION 'Invalid grocery list'; END IF;
    INSERT INTO public.grocery_lists(user_id,list_date,name,source,idempotency_key)
      VALUES(p_owner,p_day,'Grocery list','app','grocery-list:'||p_day)
      ON CONFLICT(user_id,list_date,name) DO UPDATE SET updated_at=now() RETURNING id INTO parent;
    DELETE FROM public.grocery_items i WHERE i.user_id=p_owner AND i.grocery_list_id=parent
      AND NOT EXISTS(SELECT FROM jsonb_array_elements(p_value) v WHERE (v->>'id')::uuid=i.id);
    pos := 0;
    FOR item IN SELECT value FROM jsonb_array_elements(p_value) LOOP
      INSERT INTO public.grocery_items(id,user_id,grocery_list_id,idempotency_key,name,quantity,unit,quantity_text,category,checked,checked_at,position,notes)
        VALUES((item->>'id')::uuid,p_owner,parent,item->>'id',item->>'name',(item->>'quantity')::numeric,item->>'unit',
          item->>'quantity_text',item->>'category',(item->>'checked')::boolean,CASE WHEN (item->>'checked')::boolean THEN now() END,pos,item->>'notes')
        ON CONFLICT(id) DO UPDATE SET name=excluded.name,quantity=excluded.quantity,unit=excluded.unit,quantity_text=excluded.quantity_text,
          category=excluded.category,checked=excluded.checked,checked_at=CASE WHEN excluded.checked=grocery_items.checked THEN grocery_items.checked_at ELSE excluded.checked_at END,
          position=excluded.position,notes=excluded.notes WHERE grocery_items.user_id=p_owner AND grocery_items.grocery_list_id=parent;
      IF NOT FOUND THEN RAISE EXCEPTION 'Grocery item unavailable'; END IF;
      pos := pos+1;
    END LOOP;
  ELSE
    RAISE EXCEPTION 'Unsupported write';
  END IF;
  SELECT revision INTO STRICT current_revision FROM public.coach_action_revisions WHERE user_id=p_owner;
  DELETE FROM public.log_write_receipts WHERE user_id=p_owner AND created_at<now()-interval '7 days';
  INSERT INTO public.log_write_receipts(user_id,request_id,payload_hash,revision) VALUES(p_owner,p_request,fingerprint,current_revision);
  RETURN current_revision;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_log_change(uuid,date,text,text,jsonb,uuid,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.apply_log_change(uuid,date,text,text,jsonb,uuid,uuid) TO authenticated,service_role;
