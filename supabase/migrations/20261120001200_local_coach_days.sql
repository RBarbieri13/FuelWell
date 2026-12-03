-- The day and its IANA zone are supplied by the authenticated server route.
-- An unset zone defaults to UTC for older callers.
ALTER FUNCTION public.commit_coach_confirmation(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean) RESET timezone;
ALTER FUNCTION public.save_coach_grocery_change(uuid,uuid,date,uuid,text,jsonb,jsonb,text) RESET timezone;

CREATE FUNCTION public.commit_coach_confirmation_in_zone(
  p_owner uuid,p_conversation uuid,p_tool text,p_nonce text,p_expires timestamptz,p_day date,p_revision uuid,
  p_mutation jsonb,p_context jsonb,p_cancel boolean,p_zone text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
DECLARE outcome text; saved_revision uuid;
BEGIN
  PERFORM set_config('TimeZone',p_zone,true);
  outcome := public.commit_coach_confirmation(p_owner,p_conversation,p_tool,p_nonce,p_expires,p_day,p_revision,p_mutation,p_context,p_cancel);
  IF outcome='saved' AND p_tool='edit_meal' AND p_mutation->'inverse'->>'kind'='update_meal' THEN
    SELECT revision INTO STRICT saved_revision FROM public.coach_action_revisions WHERE user_id=p_owner;
    PERFORM public.remember_coach_undo(p_owner,p_conversation,p_day,saved_revision,p_mutation->>'label',p_mutation->'inverse','{}');
  END IF;
  RETURN outcome;
END;
$$;
CREATE FUNCTION public.save_coach_grocery_change_in_zone(
  p_owner uuid,p_conversation uuid,p_day date,p_revision uuid,p_tool text,p_items jsonb,p_inverse jsonb,p_label text,p_zone text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' SET timezone='UTC' AS $$
BEGIN
  PERFORM set_config('TimeZone',p_zone,true);
  PERFORM public.save_coach_grocery_change(p_owner,p_conversation,p_day,p_revision,p_tool,p_items,p_inverse,p_label);
END;
$$;
REVOKE ALL ON FUNCTION public.commit_coach_confirmation_in_zone(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean,text),
  public.save_coach_grocery_change_in_zone(uuid,uuid,date,uuid,text,jsonb,jsonb,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.commit_coach_confirmation_in_zone(uuid,uuid,text,text,timestamptz,date,uuid,jsonb,jsonb,boolean,text),
  public.save_coach_grocery_change_in_zone(uuid,uuid,date,uuid,text,jsonb,jsonb,text,text) TO service_role;
