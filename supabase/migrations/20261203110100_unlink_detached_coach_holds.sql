-- 20261203090100 keeps a deleted member's Coach spend holds for the rest of the 24-hour
-- window with the user id removed. The hold id stayed, and the application derives it from
-- the user id, the operation, the request's Idempotency-Key and a sequence number, and
-- sends it to the provider as X-Client-Request-Id. Anyone holding the deleted user id and
-- the request key (request logs, provider logs, backups) could recompute the id and find
-- the retained row with its plan, model, cents and time.
--
-- A hold that loses its user now gets a new random id in the same moment, and its usage
-- row follows it. The trigger runs on the update that removes the user id, which is the
-- foreign key's ON DELETE SET NULL action, so it covers finish_confirmed_account_deletion
-- and every other delete of an auth.users row alike. Amounts, plan and times are not
-- touched, so the plan's rolling total is unchanged.
--
-- Consequence: a detached hold can no longer be matched to the provider's records by
-- request id. Its owner is gone and coach_settle_usage could not have settled it anyway;
-- it keeps counting at its ceiling (or its settled cost) until it leaves the window.
--
-- coach_usage.reservation_id has no ON UPDATE action. Both sides change in one statement
-- instead, because the key is checked when the statement ends; that avoids rebuilding the
-- key, which would lock both tables and rescan coach_usage.
--
-- Existing rows: only holds with no user are rewritten by the last statement, for an
-- installation where 20261203090100 already detached some. Holds that belong to a user
-- keep their id.
CREATE OR REPLACE FUNCTION public.coach_unlink_detached_hold() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  fresh uuid := gen_random_uuid();
BEGIN
  WITH moved AS (
    UPDATE public.coach_usage_reservations SET id = fresh WHERE id = NEW.id RETURNING 1)
  UPDATE public.coach_usage SET reservation_id = fresh WHERE reservation_id = NEW.id;
  RETURN NULL;
END; $$;
REVOKE ALL ON FUNCTION public.coach_unlink_detached_hold() FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  -- Creating the trigger needs the table only for an instant, but would queue behind a
  -- long transaction and block reservations meanwhile. Give up instead; a re-run is safe.
  PERFORM set_config('lock_timeout', '5s', true);
  CREATE OR REPLACE TRIGGER coach_unlink_detached_hold AFTER UPDATE OF user_id ON public.coach_usage_reservations
    FOR EACH ROW WHEN (OLD.user_id IS NOT NULL AND NEW.user_id IS NULL)
    EXECUTE FUNCTION public.coach_unlink_detached_hold();
END $$;

COMMENT ON TABLE public.coach_usage_reservations IS
  'Each dispatched attempt has one hold. Its plan, tariff, ceiling and time never change; the only later writes are the marks released_at and unpriced_at, each set at most once, and the removal of the user when the account is deleted, which also replaces the id with a random one. The hold UUID is sent as X-Client-Request-Id. An attempt without a matching coach_usage.reservation_id remains fully reserved until it leaves the rolling 24-hour window, unless coach_release_usage released it: a released hold counts nothing toward spend, still counts toward the per-minute request limit, and is removed after the window. A usage row or unpriced_at outweighs released_at. The record of every other hold remains available for reconciliation. After independently verifying actual provider usage, settle with coach_settle_usage using the original owner and measured token/search counts.';

WITH swap AS (
  SELECT id AS old_id, gen_random_uuid() AS new_id FROM public.coach_usage_reservations WHERE user_id IS NULL),
moved AS (
  UPDATE public.coach_usage_reservations h SET id = swap.new_id FROM swap WHERE h.id = swap.old_id RETURNING 1)
UPDATE public.coach_usage u SET reservation_id = swap.new_id FROM swap WHERE u.reservation_id = swap.old_id;
