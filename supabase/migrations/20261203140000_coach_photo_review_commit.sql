-- One new Coach function. No table, column, index or stored row changes.
--
-- A photo review card is the card a member answers before a meal read from a photo is
-- saved. Until now the Yes on that card saved the meal through commit_coach_tool and left
-- the card itself unused, and the Cancel recorded its use through
-- commit_coach_confirmation after looking for the save. Nothing was held between the two
-- requests, so Yes and Cancel arriving together could record "cancelled" and then save the
-- meal. Two cards issued for the same meal from the same photo could also each save a copy.
--
-- commit_coach_photo_review answers one card in one transaction. It takes the account's
-- Coach revision row first, as every Coach commit does, so two answers to one card, or to
-- two cards for one meal, run one after the other:
--
--   Yes     the card's own receipt exists        -> 'replayed' with the stored result
--           the card is past its time            -> 'unavailable'
--           the card was cancelled               -> 'used'
--           another card saved this meal         -> 'other_card' (this card is used up)
--           otherwise                            -> the card and the photo are recorded as
--                                                   used and commit_coach_tool saves the
--                                                   meal: 'saved' with the stored result
--   Cancel  the card's own receipt exists        -> 'replayed', nothing is undone
--           the card is past its time            -> 'unavailable'
--           the card was already used            -> 'used'
--           otherwise                            -> the card is recorded as used with a
--                                                   'cancelled-confirmation' audit row:
--                                                   'cancelled'. Another card for the same
--                                                   meal can still save.
--
-- The meal is recorded in coach_confirmation_uses under 'photo-review:' and p_photo, an id
-- the server derives from the photo's message row and the meal on the card, so each other
-- meal from one photo needs and gets its own card. The save itself, its receipt, its audit row and its
-- revision check are commit_coach_tool's, unchanged. A failed save rolls the uses back.
--
-- Created inside one block under the five second lock timeout the other migrations of this
-- release use. Creating a function waits on no table.
DO $migration$
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);

  CREATE OR REPLACE FUNCTION public.commit_coach_photo_review(
    p_owner uuid,p_conversation uuid,p_request uuid,p_tool text,p_hash text,p_nonce text,p_expires timestamptz,
    p_photo uuid,p_cancel boolean,p_revision uuid,p_day date,p_zone text,p_result jsonb,p_context jsonb,p_undo jsonb
  ) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $fn$
  BEGIN
    PERFORM 1 FROM public.coach_action_revisions WHERE user_id=p_owner FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Coach revision unavailable'; END IF;
    IF p_tool NOT IN ('log_meal','log_custom_meal','log_recipe_as_meal') OR p_nonce IS NULL OR p_photo IS NULL THEN
      RAISE EXCEPTION 'Unsupported photo review';
    END IF;
    PERFORM 1 FROM public.coach_conversations WHERE user_id=p_owner AND id=p_conversation AND archived_at IS NULL FOR SHARE;
    IF NOT FOUND THEN RETURN jsonb_build_object('outcome','unavailable'); END IF;

    IF EXISTS(SELECT FROM public.coach_tool_receipts WHERE user_id=p_owner AND request_id=p_request AND expires_at>now()) THEN
      IF p_cancel THEN RETURN jsonb_build_object('outcome','replayed'); END IF;
      RETURN jsonb_build_object('outcome','replayed','result',
        public.commit_coach_tool(p_owner,p_conversation,p_request,p_tool,p_hash,p_revision,p_day,p_zone,p_result,p_context,NULL,p_undo,NULL));
    END IF;
    IF p_expires IS NULL OR p_expires<=clock_timestamp() THEN RETURN jsonb_build_object('outcome','unavailable'); END IF;

    INSERT INTO public.coach_confirmation_uses(nonce_hash,user_id,conversation_id,tool,expires_at)
      VALUES(p_nonce,p_owner,p_conversation,p_tool,p_expires) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN jsonb_build_object('outcome','used'); END IF;
    IF p_cancel THEN
      INSERT INTO public.coach_audit(user_id,tool,result_summary) VALUES(p_owner,p_tool,'cancelled-confirmation');
      RETURN jsonb_build_object('outcome','cancelled');
    END IF;

    IF jsonb_array_length(coalesce(p_result->'mutations','[]'))<>1 OR p_result->'mutations'->0->>'kind' IS DISTINCT FROM 'add_meal' THEN
      RAISE EXCEPTION 'A photo review saves exactly one meal';
    END IF;
    INSERT INTO public.coach_confirmation_uses(nonce_hash,user_id,conversation_id,tool,expires_at)
      VALUES('photo-review:'||p_photo::text,p_owner,p_conversation,p_tool,p_expires) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN jsonb_build_object('outcome','other_card'); END IF;
    RETURN jsonb_build_object('outcome','saved','result',
      public.commit_coach_tool(p_owner,p_conversation,p_request,p_tool,p_hash,p_revision,p_day,p_zone,p_result,p_context,NULL,p_undo,NULL));
  END;
  $fn$;
  REVOKE ALL ON FUNCTION public.commit_coach_photo_review(uuid,uuid,uuid,text,text,text,timestamptz,uuid,boolean,uuid,date,text,jsonb,jsonb,jsonb)
    FROM PUBLIC,anon,authenticated;
  GRANT EXECUTE ON FUNCTION public.commit_coach_photo_review(uuid,uuid,uuid,text,text,text,timestamptz,uuid,boolean,uuid,date,text,jsonb,jsonb,jsonb)
    TO service_role;
END $migration$;
