-- commit_coach_photo_review answers one photo review card in one transaction: the Yes uses
-- the card and saves the meal together, the Cancel uses the card, and a second card for the
-- same photo cannot save a second copy. Calls are made as service_role, the only role that
-- may run it.
BEGIN;
INSERT INTO auth.users(id,email) VALUES ('0c500000-0000-4000-8000-00000000000a','photo-review@example.invalid');
INSERT INTO public.coach_conversations(id,user_id) VALUES ('0c510000-0000-4000-8000-000000000001','0c500000-0000-4000-8000-00000000000a');
SELECT set_config('request.jwt.claims','{"sub":"0c500000-0000-4000-8000-00000000000a","role":"service_role"}',true) \gset
CREATE TEMP TABLE probe AS SELECT
  '0c500000-0000-4000-8000-00000000000a'::uuid AS owner, '0c510000-0000-4000-8000-000000000001'::uuid AS conversation,
  '0c520000-0000-4000-8000-000000000001'::uuid AS photo_one, '0c520000-0000-4000-8000-000000000002'::uuid AS photo_two,
  '0c520000-0000-4000-8000-000000000003'::uuid AS photo_three,
  (SELECT revision FROM public.coach_action_revisions WHERE user_id='0c500000-0000-4000-8000-00000000000a') AS first_revision,
  NULL::jsonb AS first_save;
CREATE FUNCTION pg_temp.plate(meal int) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('persisted',true,'modelResult','{"logged":true}'::jsonb,'mutations',jsonb_build_array(
    jsonb_build_object('kind','add_meal','meal',jsonb_build_object('id',format('0c530000-0000-4000-8000-%s',lpad(meal::text,12,'0')),
      'name','Plate','loggedAt',now()::text,'mealType','lunch','items',jsonb_build_array(jsonb_build_object(
        'id',format('0c540000-0000-4000-8000-%s',lpad(meal::text,12,'0')),'name','Chicken','calories',248,'nutritionSource','photo_estimate',
        'protein',46,'servings',1,'carbs',0,'fat',5))))))
$$;
CREATE FUNCTION pg_temp.request(card int) RETURNS uuid LANGUAGE sql AS $$
  SELECT format('0c550000-0000-4000-8000-%s',lpad(card::text,12,'0'))::uuid
$$;
-- One answer to one card. A NULL meal is a Cancel.
CREATE FUNCTION pg_temp.revision() RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT revision FROM public.coach_action_revisions WHERE user_id='0c500000-0000-4000-8000-00000000000a'
$$;
CREATE FUNCTION pg_temp.answer(card int, photo uuid, meal int, revision uuid DEFAULT NULL, expires timestamptz DEFAULT now()+interval '5 minutes')
RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.commit_coach_photo_review(owner,conversation,pg_temp.request(card),'log_meal','hash-'||card,'nonce-'||card,expires,photo,
    meal IS NULL,coalesce(revision,pg_temp.revision()),current_date,'UTC',
    CASE WHEN meal IS NOT NULL THEN pg_temp.plate(meal) END,NULL,NULL) FROM probe
$$;
CREATE FUNCTION pg_temp.meals() RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*) FROM public.meals WHERE user_id='0c500000-0000-4000-8000-00000000000a'
$$;
CREATE FUNCTION pg_temp.audits(summary text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*) FROM public.coach_audit WHERE user_id='0c500000-0000-4000-8000-00000000000a' AND tool='log_meal' AND result_summary=summary
$$;
CREATE FUNCTION pg_temp.used(key text) RETURNS boolean LANGUAGE sql SECURITY DEFINER AS $$
  SELECT EXISTS(SELECT FROM public.coach_confirmation_uses WHERE user_id='0c500000-0000-4000-8000-00000000000a' AND nonce_hash=key)
$$;
CREATE FUNCTION pg_temp.saves_at_use(key text) RETURNS bigint LANGUAGE sql SECURITY DEFINER AS $$
  SELECT count(*) FROM public.coach_audit a JOIN public.coach_confirmation_uses u ON u.user_id=a.user_id AND u.consumed_at=a.ts
  WHERE u.nonce_hash=key AND a.tool='log_meal' AND a.result_summary='mutation-saved'
$$;
GRANT ALL ON probe TO service_role;

DO $$
BEGIN
  IF has_function_privilege('authenticated','public.commit_coach_photo_review(uuid,uuid,uuid,text,text,text,timestamptz,uuid,boolean,uuid,date,text,jsonb,jsonb,jsonb)','EXECUTE')
    OR has_function_privilege('anon','public.commit_coach_photo_review(uuid,uuid,uuid,text,text,text,timestamptz,uuid,boolean,uuid,date,text,jsonb,jsonb,jsonb)','EXECUTE')
    THEN RAISE EXCEPTION 'A member or a visitor can answer a photo review card directly'; END IF;
  IF (SELECT proconfig FROM pg_proc WHERE proname='commit_coach_photo_review') IS DISTINCT FROM ARRAY['search_path=""'] THEN
    RAISE EXCEPTION 'The search path is not pinned';
  END IF;
END $$;

SET LOCAL ROLE service_role;
DO $$
DECLARE answer jsonb;
BEGIN
  -- Card 1 is cancelled. Its Yes afterwards saves nothing, and its photo stays open.
  answer := pg_temp.answer(1,(SELECT photo_one FROM probe),NULL);
  IF answer <> '{"outcome":"cancelled"}' OR pg_temp.audits('cancelled-confirmation') <> 1 OR NOT pg_temp.used('nonce-1') THEN
    RAISE EXCEPTION 'The cancel did not use the card: %', answer; END IF;
  answer := pg_temp.answer(1,(SELECT photo_one FROM probe),1);
  IF answer <> '{"outcome":"used"}' OR pg_temp.meals() <> 0 THEN RAISE EXCEPTION 'A cancelled card saved a meal: %', answer; END IF;
  answer := pg_temp.answer(1,(SELECT photo_one FROM probe),NULL);
  IF answer <> '{"outcome":"used"}' OR pg_temp.audits('cancelled-confirmation') <> 1 THEN RAISE EXCEPTION 'A second cancel was recorded: %', answer; END IF;

  -- Card 2, same photo: the Yes uses the card and the photo and saves one meal.
  answer := pg_temp.answer(2,(SELECT photo_one FROM probe),2);
  UPDATE probe SET first_save = answer->'result';
  IF answer->>'outcome' <> 'saved' OR answer->'result' IS DISTINCT FROM pg_temp.plate(2) OR pg_temp.meals() <> 1
    OR pg_temp.audits('mutation-saved') <> 1 OR NOT pg_temp.used('nonce-2')
    OR NOT pg_temp.used('photo-review:'||(SELECT photo_one FROM probe)) THEN
    RAISE EXCEPTION 'The confirm did not save one meal and use the card and the photo: %', answer; END IF;
  -- The route tells a retry what the first use did by matching the use to its audit row.
  IF pg_temp.saves_at_use('nonce-2') <> 1 THEN
    RAISE EXCEPTION 'The use of the card and the save do not share one timestamp'; END IF;

  -- A second tap of card 2, and a Cancel after its save, change nothing.
  answer := pg_temp.answer(2,(SELECT photo_one FROM probe),2,(SELECT first_revision FROM probe));
  IF answer->>'outcome' <> 'replayed' OR answer->'result' IS DISTINCT FROM (SELECT first_save FROM probe) OR pg_temp.meals() <> 1 THEN
    RAISE EXCEPTION 'The second tap did not return the first save: %', answer; END IF;
  answer := pg_temp.answer(2,(SELECT photo_one FROM probe),NULL);
  IF answer <> '{"outcome":"replayed"}' OR pg_temp.meals() <> 1 OR pg_temp.audits('cancelled-confirmation') <> 1 THEN
    RAISE EXCEPTION 'A cancel after the save was recorded or removed the meal: %', answer; END IF;

  -- Card 3 is another card for the same photo: no second copy, and the card is used up.
  answer := pg_temp.answer(3,(SELECT photo_one FROM probe),3);
  IF answer <> '{"outcome":"other_card"}' OR pg_temp.meals() <> 1 OR NOT pg_temp.used('nonce-3') OR pg_temp.audits('mutation-saved') <> 1 THEN
    RAISE EXCEPTION 'A second card for one photo saved a second copy: %', answer; END IF;

  -- Card 4 belongs to another photo and saves.
  answer := pg_temp.answer(4,(SELECT photo_two FROM probe),4);
  IF answer->>'outcome' <> 'saved' OR pg_temp.meals() <> 2 THEN RAISE EXCEPTION 'A card for another photo did not save: %', answer; END IF;

  -- A card past its time does nothing either way.
  answer := pg_temp.answer(5,(SELECT photo_three FROM probe),5,NULL,now()-interval '1 second');
  IF answer <> '{"outcome":"unavailable"}' OR pg_temp.used('nonce-5') OR pg_temp.meals() <> 2 THEN RAISE EXCEPTION 'An expired card saved: %', answer; END IF;
  answer := pg_temp.answer(5,(SELECT photo_three FROM probe),NULL,NULL,now()-interval '1 second');
  IF answer <> '{"outcome":"unavailable"}' OR pg_temp.used('nonce-5') THEN RAISE EXCEPTION 'An expired card was cancelled: %', answer; END IF;
END $$;

-- A save that fails leaves the card and the photo unused, so the member can try again.
DO $$
BEGIN
  BEGIN
    PERFORM pg_temp.answer(6,(SELECT photo_three FROM probe),6,(SELECT first_revision FROM probe));
    RAISE EXCEPTION 'A save against a stale revision went through';
  EXCEPTION WHEN serialization_failure THEN NULL;
  END;
  IF pg_temp.used('nonce-6') OR pg_temp.used('photo-review:'||(SELECT photo_three FROM probe)) OR pg_temp.meals() <> 2 THEN
    RAISE EXCEPTION 'A failed save used the card or the photo';
  END IF;
  IF pg_temp.answer(6,(SELECT photo_three FROM probe),6)->>'outcome' <> 'saved' OR pg_temp.meals() <> 3 THEN
    RAISE EXCEPTION 'The card could not be used after the failed save';
  END IF;
END $$;

-- Only a single meal, and only a meal tool, can be saved this way.
DO $$
BEGIN
  BEGIN
    PERFORM public.commit_coach_photo_review(owner,conversation,pg_temp.request(7),'log_meal','hash-7','nonce-7',now()+interval '5 minutes',
      gen_random_uuid(),false,pg_temp.revision(),current_date,'UTC',
      jsonb_set(pg_temp.plate(7),'{mutations}',pg_temp.plate(7)->'mutations'||pg_temp.plate(8)->'mutations'),NULL,NULL) FROM probe;
    RAISE EXCEPTION 'Two meals were saved from one card';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'A photo review saves exactly one meal' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.commit_coach_photo_review(owner,conversation,pg_temp.request(8),'log_water','hash-8','nonce-8',now()+interval '5 minutes',
      gen_random_uuid(),true,NULL,NULL,'UTC',NULL,NULL,NULL) FROM probe;
    RAISE EXCEPTION 'A tool that logs no meal was answered as a photo review';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'Unsupported photo review' THEN RAISE; END IF;
  END;
  IF pg_temp.used('nonce-7') OR pg_temp.used('nonce-8') OR pg_temp.meals() <> 3 THEN RAISE EXCEPTION 'A refused answer left a use behind'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
