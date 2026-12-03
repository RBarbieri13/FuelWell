-- Only the server may read restoration data. A later tracked edit invalidates
-- the receipt; every capture replaces the previous receipt for this account.
CREATE TABLE public.coach_undo_receipts (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  conversation_id uuid NOT NULL REFERENCES public.coach_conversations(id) ON DELETE CASCADE,
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  revision uuid NOT NULL,
  action_day date NOT NULL,
  expires_at timestamptz NOT NULL,
  label text NOT NULL,
  inverse jsonb NOT NULL,
  original_rows jsonb NOT NULL
);
ALTER TABLE public.coach_undo_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.coach_undo_receipts FROM PUBLIC, anon, authenticated, service_role;
CREATE INDEX coach_undo_expiry_idx ON public.coach_undo_receipts(expires_at);

-- Only the display inverse is returned to application code. Original rows
-- (including meal metadata, set data and grocery notes) stay in PostgreSQL.
CREATE FUNCTION public.read_coach_undo(p_owner uuid,p_conversation uuid,p_revision uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
  DELETE FROM public.coach_undo_receipts WHERE expires_at <= clock_timestamp();
  SELECT jsonb_build_object('id',id,'label',label,'inverse',inverse) INTO result
    FROM public.coach_undo_receipts WHERE user_id=p_owner AND conversation_id=p_conversation AND revision=p_revision;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.read_coach_undo(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.read_coach_undo(uuid,uuid,uuid) TO service_role;

CREATE FUNCTION public.coach_original_rows(p_owner uuid,p_day date,p_mutation jsonb)
RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  parent jsonb;
  session_id uuid;
  key text := p_mutation->>'workoutId';
BEGIN
  CASE p_mutation->>'kind'
  WHEN 'remove_meal' THEN
    SELECT to_jsonb(m) INTO STRICT parent FROM public.meals m
      WHERE m.user_id=p_owner AND m.id=(p_mutation->>'mealId')::uuid AND m.logged_at::date=p_day;
    RETURN jsonb_build_object('meal',parent,'items',(SELECT coalesce(jsonb_agg(i),'[]') FROM public.meal_items i WHERE i.meal_id=(parent->>'id')::uuid));
  WHEN 'remove_workout' THEN
    IF p_mutation->>'source'='manual_activity' THEN
      SELECT to_jsonb(a) INTO STRICT parent FROM public.activity_entries a WHERE a.user_id=p_owner
        AND a.activity_date=p_day AND a.idempotency_key IN (key,'activity-entry:'||p_day||':'||key);
      RETURN jsonb_build_object('activity',parent);
    END IF;
    SELECT to_jsonb(s) INTO STRICT parent FROM public.workout_sessions s WHERE s.user_id=p_owner
      AND s.session_date=p_day AND s.idempotency_key IN (key,'workout-entry:'||p_day||':'||key);
    session_id := (parent->>'id')::uuid;
    RETURN jsonb_build_object('session',parent,
      'exercises',(SELECT coalesce(jsonb_agg(e),'[]') FROM public.workout_exercises e WHERE e.workout_session_id=session_id AND e.user_id=p_owner),
      'sets',(SELECT coalesce(jsonb_agg(s),'[]') FROM public.workout_sets s WHERE s.workout_session_id=session_id AND s.user_id=p_owner));
  WHEN 'set_grocery' THEN
    SELECT to_jsonb(l) INTO parent FROM public.grocery_lists l
      WHERE l.user_id=p_owner AND l.list_date=p_day AND l.name='Grocery list';
    RETURN jsonb_build_object('list',parent,'items',(SELECT coalesce(jsonb_agg(i),'[]') FROM public.grocery_items i
      WHERE i.user_id=p_owner AND i.grocery_list_id=(parent->>'id')::uuid));
  ELSE RETURN NULL;
  END CASE;
END;
$$;
REVOKE ALL ON FUNCTION public.coach_original_rows(uuid,date,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.remember_coach_undo(p_owner uuid,p_conversation uuid,p_day date,p_revision uuid,
  p_label text,p_inverse jsonb,p_rows jsonb) RETURNS void
LANGUAGE sql SET search_path='' AS $$
  DELETE FROM public.coach_undo_receipts WHERE expires_at <= clock_timestamp();
  INSERT INTO public.coach_undo_receipts(user_id,conversation_id,action_day,revision,expires_at,label,inverse,original_rows)
  VALUES(p_owner,p_conversation,p_day,p_revision,clock_timestamp()+interval '5 minutes',p_label,p_inverse,p_rows)
  ON CONFLICT(user_id) DO UPDATE SET id=gen_random_uuid(),conversation_id=excluded.conversation_id,
    action_day=excluded.action_day,revision=excluded.revision,expires_at=excluded.expires_at,
    label=excluded.label,inverse=excluded.inverse,original_rows=excluded.original_rows;
$$;
REVOKE ALL ON FUNCTION public.remember_coach_undo(uuid,uuid,date,uuid,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION public.restore_coach_undo(p_owner uuid,p_conversation uuid,p_day date,p_revision uuid,p_mutation jsonb)
RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
DECLARE
  saved public.coach_undo_receipts%ROWTYPE;
  original jsonb;
  list_id uuid;
BEGIN
  DELETE FROM public.coach_undo_receipts WHERE user_id=p_owner AND conversation_id=p_conversation
    AND id=(p_mutation->>'receiptId')::uuid AND action_day=p_day AND revision=p_revision AND expires_at>clock_timestamp()
    AND inverse=(p_mutation-'receiptId') RETURNING * INTO STRICT saved;
  original := saved.original_rows;
  IF original ? 'meal' THEN
    INSERT INTO public.meals SELECT * FROM jsonb_populate_record(NULL::public.meals,original->'meal');
    INSERT INTO public.meal_items SELECT * FROM jsonb_populate_recordset(NULL::public.meal_items,original->'items');
    UPDATE public.daily_logs SET calories_consumed=t.kcal,protein_consumed=t.protein,carbs_consumed=t.carbs,fat_consumed=t.fat,updated_at=now()
      FROM (SELECT round(coalesce(sum(i.calories),0)) kcal,coalesce(sum(i.protein),0) protein,
        coalesce(sum(i.carbs),0) carbs,coalesce(sum(i.fat),0) fat FROM public.meals m JOIN public.meal_items i ON i.meal_id=m.id
        WHERE m.user_id=p_owner AND m.logged_at::date=p_day) t WHERE user_id=p_owner AND log_date=p_day;
  ELSIF original ? 'session' THEN
    INSERT INTO public.workout_sessions SELECT * FROM jsonb_populate_record(NULL::public.workout_sessions,original->'session');
    INSERT INTO public.workout_exercises SELECT * FROM jsonb_populate_recordset(NULL::public.workout_exercises,original->'exercises');
    INSERT INTO public.workout_sets SELECT * FROM jsonb_populate_recordset(NULL::public.workout_sets,original->'sets');
  ELSIF original ? 'activity' THEN
    INSERT INTO public.activity_entries SELECT * FROM jsonb_populate_record(NULL::public.activity_entries,original->'activity');
  ELSIF original ? 'list' THEN
    SELECT id INTO list_id FROM public.grocery_lists WHERE user_id=p_owner AND list_date=p_day AND name='Grocery list';
    IF original->'list'='null'::jsonb THEN
      DELETE FROM public.grocery_lists WHERE user_id=p_owner AND id=list_id;
    ELSE
      IF list_id IS DISTINCT FROM (original->'list'->>'id')::uuid THEN RAISE EXCEPTION 'Grocery list changed'; END IF;
      DELETE FROM public.grocery_items WHERE user_id=p_owner AND grocery_list_id=list_id;
      -- normalized_name is a generated column.
      INSERT INTO public.grocery_items(id,user_id,grocery_list_id,idempotency_key,name,quantity,unit,quantity_text,category,
        checked,checked_at,source_recipe_id,position,notes,created_at,updated_at)
        SELECT id,user_id,grocery_list_id,idempotency_key,name,quantity,unit,quantity_text,category,
          checked,checked_at,source_recipe_id,position,notes,created_at,updated_at
        FROM jsonb_populate_recordset(NULL::public.grocery_items,original->'items');
    END IF;
  ELSE RAISE EXCEPTION 'Unknown Coach undo receipt'; END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.restore_coach_undo(uuid,uuid,date,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;
