-- A retry of one Coach action that finds its receipt returns the stored result and saves
-- nothing again, but it must still leave a trace: one 'receipt-replayed' audit row naming
-- the request, at most one per receipt per minute so a retry loop cannot flood the log.
-- Calls are made as service_role, the only role that may run commit_coach_tool.
BEGIN;
INSERT INTO auth.users(id,email) VALUES ('0b500000-0000-4000-8000-00000000000a','replay-audit@example.invalid');
INSERT INTO public.coach_conversations(id,user_id) VALUES ('0b510000-0000-4000-8000-000000000001','0b500000-0000-4000-8000-00000000000a');
CREATE TEMP TABLE probe AS SELECT
  '0b500000-0000-4000-8000-00000000000a'::uuid AS owner, '0b510000-0000-4000-8000-000000000001'::uuid AS conversation,
  '0b520000-0000-4000-8000-000000000001'::uuid AS request, '0b530000-0000-4000-8000-000000000001'::uuid AS meal,
  (SELECT revision FROM public.coach_action_revisions WHERE user_id='0b500000-0000-4000-8000-00000000000a') AS first_revision,
  NULL::uuid AS saved_revision, NULL::jsonb AS saved_result, NULL::jsonb AS call;
UPDATE probe SET call = jsonb_build_object('persisted',true,'modelResult','{"logged":true}'::jsonb,'mutations',jsonb_build_array(
  jsonb_build_object('kind','add_meal','meal',jsonb_build_object('id',meal,'name','Dinner','loggedAt',now()::text,'mealType','dinner','items',
    jsonb_build_array(jsonb_build_object('id','0b540000-0000-4000-8000-000000000001','name','Rice','calories',200,'nutritionSource','manual',
      'protein',2,'servings',1,'carbs',40,'fat',0))))));
CREATE FUNCTION pg_temp.state() RETURNS text LANGUAGE sql AS $$
  SELECT concat_ws('|',
    (SELECT revision FROM public.coach_action_revisions WHERE user_id='0b500000-0000-4000-8000-00000000000a'),
    (SELECT md5(coalesce(string_agg(m::text,',' ORDER BY id),'')) FROM public.meals m WHERE user_id='0b500000-0000-4000-8000-00000000000a'),
    (SELECT md5(coalesce(string_agg(i::text,',' ORDER BY i.id),'')) FROM public.meal_items i JOIN public.meals m ON m.id=i.meal_id WHERE m.user_id='0b500000-0000-4000-8000-00000000000a'),
    (SELECT md5(coalesce(string_agg(d::text,',' ORDER BY id),'')) FROM public.daily_logs d WHERE user_id='0b500000-0000-4000-8000-00000000000a'),
    (SELECT md5(coalesce(string_agg(r::text,',' ORDER BY request_id),'')) FROM public.coach_tool_receipts r WHERE user_id='0b500000-0000-4000-8000-00000000000a'),
    (SELECT count(*) FROM public.coach_undo_receipts WHERE user_id='0b500000-0000-4000-8000-00000000000a'),
    (SELECT count(*) FROM public.coach_audit WHERE user_id='0b500000-0000-4000-8000-00000000000a' AND result_summary<>'receipt-replayed'))
$$;
CREATE FUNCTION pg_temp.replays() RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM public.coach_audit WHERE user_id='0b500000-0000-4000-8000-00000000000a' AND tool='log_meal'
    AND result_summary='receipt-replayed' AND args_jsonb->>'request_id'='0b520000-0000-4000-8000-000000000001'
$$;
GRANT ALL ON probe TO service_role;
SELECT set_config('request.jwt.claims','{"sub":"0b500000-0000-4000-8000-00000000000a","role":"authenticated"}',true) \gset

SET LOCAL ROLE service_role;
UPDATE probe SET saved_result = public.commit_coach_tool(owner,conversation,request,'log_meal','hash-1',first_revision,current_date,'UTC',call,NULL,NULL,NULL,NULL);
RESET ROLE;
UPDATE probe SET saved_revision = (SELECT revision FROM public.coach_action_revisions WHERE user_id=owner);
CREATE TEMP TABLE saved AS SELECT pg_temp.state() AS state;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.meals WHERE id=(SELECT meal FROM probe)) <> 1 OR pg_temp.replays() <> 0
    OR (SELECT count(*) FROM public.coach_audit WHERE user_id=(SELECT owner FROM probe) AND tool='log_meal' AND result_summary='mutation-saved') <> 1
    THEN RAISE EXCEPTION 'The first commit did not save one meal with one audit row'; END IF;
END $$;

-- The retry arrives with the revision the client first saw, which is stale by now.
SET LOCAL ROLE service_role;
DO $$
DECLARE replayed jsonb;
BEGIN
  SELECT public.commit_coach_tool(owner,conversation,request,'log_meal','hash-1',first_revision,current_date,'UTC',call,NULL,NULL,NULL,NULL)
    INTO replayed FROM probe;
  IF replayed IS DISTINCT FROM (SELECT saved_result FROM probe) THEN RAISE EXCEPTION 'The replay did not return the original receipt'; END IF;
END $$;
RESET ROLE;
DO $$
BEGIN
  IF pg_temp.state() <> (SELECT state FROM saved) THEN RAISE EXCEPTION 'The replay changed saved state'; END IF;
  IF pg_temp.replays() <> 1 THEN RAISE EXCEPTION 'Expected exactly one receipt-replayed audit row for the replay, found %', pg_temp.replays(); END IF;
  IF (SELECT count(*) FROM public.coach_audit WHERE user_id=(SELECT owner FROM probe)) <> 2
    THEN RAISE EXCEPTION 'The replay wrote audit rows other than its own'; END IF;
END $$;

-- An immediate second replay is inside the same minute: served, not logged again.
SET LOCAL ROLE service_role;
SELECT public.commit_coach_tool(owner,conversation,request,'log_meal','hash-1',first_revision,current_date,'UTC',call,NULL,NULL,NULL,NULL) IS NOT NULL AS served FROM probe \gset
-- A retry whose input changed is refused and logs nothing.
DO $$
BEGIN
  PERFORM public.commit_coach_tool(owner,conversation,request,'log_meal','hash-2',first_revision,current_date,'UTC',call,NULL,NULL,NULL,NULL) FROM probe;
  RAISE EXCEPTION 'A changed retry was served';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM <> 'Retry changed' THEN RAISE; END IF;
END $$;
RESET ROLE;
DO $$
BEGIN
  IF pg_temp.replays() <> 1 THEN RAISE EXCEPTION 'Replays inside one minute are not limited to one audit row (found %)', pg_temp.replays(); END IF;
END $$;

-- More than a minute later the same receipt is logged once more.
UPDATE public.coach_audit SET ts = ts - interval '2 minutes'
  WHERE user_id=(SELECT owner FROM probe) AND result_summary='receipt-replayed';
SET LOCAL ROLE service_role;
SELECT public.commit_coach_tool(owner,conversation,request,'log_meal','hash-1',first_revision,current_date,'UTC',call,NULL,NULL,NULL,NULL) IS NOT NULL AS served FROM probe \gset
RESET ROLE;
DO $$
BEGIN
  IF pg_temp.replays() <> 2 THEN RAISE EXCEPTION 'A replay after the minute passed was not logged (found %)', pg_temp.replays(); END IF;
  IF pg_temp.state() <> (SELECT state FROM saved) THEN RAISE EXCEPTION 'Later replays changed saved state'; END IF;
END $$;
ROLLBACK;
