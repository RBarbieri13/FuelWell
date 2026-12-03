-- A confirmed account deletion used to cascade away the member's spend holds and usage
-- rows, so the shared plan's rolling 24-hour total dropped although the provider cost
-- had already been incurred, and another member could then spend it again.
--
-- Rows inside the 24-hour window now stay and lose only their user reference (ON DELETE
-- SET NULL). What remains of a deleted member is plan, model, operation, token and
-- search counts, cents and timestamps, with no user id, which coach_reserve_usage still
-- counts against the plan (it selects holds by plan_id) and against no member.
-- finish_confirmed_account_deletion removes everything older than the window first, since
-- that no longer affects any allowance.
--
-- Retention consequence: de-identified rows from the last 24 hours before a deletion are
-- kept, and nothing purges them after they leave the window. They are removable at any
-- time with: DELETE FROM public.coach_usage_reservations WHERE user_id IS NULL AND
-- created_at < now() - interval '24 hours' (settled usage rows follow by cascade). On a
-- small plan the plan id plus timestamps can point back to a person, so treat these rows
-- as pseudonymous, not anonymous. Every delete of an auth.users row now detaches rather
-- than deletes, not only this function. Pre-reservation usage rows (no reservation_id)
-- inside the window cannot be tied to a plan once the membership row is gone: they lose
-- their user and count toward no plan, and fall out of the window within a day.
--
-- Replacing these keys locks auth.users against every read until the transaction commits,
-- and would queue behind any long transaction that touches it while sign-ins queue behind
-- this. Give up after five seconds instead; nothing has changed then and a re-run is safe.
DO $$
DECLARE
  fk record;
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);
  FOR fk IN
    SELECT c.conrelid::regclass AS child, c.conname
      FROM pg_constraint c
      WHERE c.contype = 'f' AND c.confrelid = 'auth.users'::regclass
        AND c.conrelid IN ('public.coach_usage'::regclass, 'public.coach_usage_reservations'::regclass)
        AND c.conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = c.conrelid AND attname = 'user_id')]
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.child, fk.conname);
  END LOOP;

  ALTER TABLE public.coach_usage ALTER COLUMN user_id DROP NOT NULL;
  ALTER TABLE public.coach_usage_reservations ALTER COLUMN user_id DROP NOT NULL;
  ALTER TABLE public.coach_usage ADD CONSTRAINT coach_usage_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users ON DELETE SET NULL;
  ALTER TABLE public.coach_usage_reservations ADD CONSTRAINT coach_usage_reservations_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users ON DELETE SET NULL;
END $$;

-- Same function as in 20261120110200_account_storage_lifecycle.sql plus the two deletes
-- that drop Coach spend records already outside the cap window.
CREATE OR REPLACE FUNCTION public.finish_confirmed_account_deletion(account_id uuid, confirmation_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM auth.users WHERE id = account_id FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS(SELECT FROM public.account_delete_confirmation_uses c
      WHERE c.user_id = account_id AND c.nonce_hash = confirmation_hash AND c.expires_at > now()) THEN
    RAISE EXCEPTION 'Fresh confirmation required' USING ERRCODE='42501';
  END IF;
  IF EXISTS(SELECT FROM storage.objects o WHERE o.bucket_id = 'coach-artifacts'
      AND split_part(o.name,'/',1) = account_id::text) THEN
    RAISE EXCEPTION 'Storage cleanup incomplete';
  END IF;
  DELETE FROM public.foods WHERE created_by = account_id;
  IF to_regclass('public.marketing_signups') IS NOT NULL THEN
    DELETE FROM public.marketing_signups WHERE auth_user_id = account_id;
  END IF;
  DELETE FROM public.founders_100 f WHERE to_jsonb(f)->>'auth_user_id' = account_id::text;
  -- Settled usage rows of a removed hold follow it through coach_usage.reservation_id.
  DELETE FROM public.coach_usage_reservations
    WHERE user_id = account_id AND created_at < clock_timestamp() - interval '24 hours';
  DELETE FROM public.coach_usage WHERE user_id = account_id AND reservation_id IS NULL
    AND coalesce(created_at, (day + 1)::timestamp AT TIME ZONE 'UTC') < clock_timestamp() - interval '24 hours';
  DELETE FROM auth.users WHERE id = account_id;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.finish_confirmed_account_deletion(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finish_confirmed_account_deletion(uuid,text) TO service_role;
