-- A confirmed account deletion used to cascade away the member's spend holds and usage
-- rows, so the shared plan's rolling 24-hour total dropped although the provider cost
-- had already been incurred, and another member could then spend it again.
--
-- The rows now stay and lose only their user reference (ON DELETE SET NULL). What
-- remains of a deleted member is plan, model, operation, token and search counts, cents
-- and timestamps, with no user id, which coach_reserve_usage still counts against the
-- plan (it selects holds by plan_id) and against no member.
--
-- Retention consequence: these de-identified rows are kept after account deletion and
-- nothing purges them yet. Rows older than the 24-hour window no longer affect any cap,
-- so a later purge of old detached rows is safe. Pre-reservation rows (coach_usage with
-- no reservation_id, written before paid metering) cannot be tied to a plan once the
-- membership row is gone, so they are kept without a user but count toward no plan;
-- they fall outside the window within a day of metering going live.
DO $$
DECLARE
  fk record;
BEGIN
  FOR fk IN
    SELECT c.conrelid::regclass AS child, c.conname
      FROM pg_constraint c
      WHERE c.contype = 'f' AND c.confrelid = 'auth.users'::regclass
        AND c.conrelid IN ('public.coach_usage'::regclass, 'public.coach_usage_reservations'::regclass)
        AND c.conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = c.conrelid AND attname = 'user_id')]
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.child, fk.conname);
  END LOOP;
END $$;

ALTER TABLE public.coach_usage ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.coach_usage_reservations ALTER COLUMN user_id DROP NOT NULL;
ALTER TABLE public.coach_usage ADD CONSTRAINT coach_usage_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users ON DELETE SET NULL;
ALTER TABLE public.coach_usage_reservations ADD CONSTRAINT coach_usage_reservations_user_id_fkey
  FOREIGN KEY (user_id) REFERENCES auth.users ON DELETE SET NULL;
