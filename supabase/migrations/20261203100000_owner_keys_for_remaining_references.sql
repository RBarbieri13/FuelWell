-- Five references let a signed-in user point one of their own rows at another user's
-- parent row: meals.daily_log_id, goal_events.goal_plan_id, daily_goal_contexts.goal_plan_id,
-- integration_daily_summaries.connected_account_id and grocery_items.source_recipe_id.
--
-- daily_logs, goal_plans and connected_accounts are private per-user rows, so those four
-- get an owner-composite foreign key like 20261120001100, with the ON DELETE action of the
-- single-column key each one replaces. Recipes are per-user rows that their owner may
-- share (is_public, readable by everyone), so a composite key would wrongly forbid a
-- shared recipe: that reference gets a trigger that accepts the writer's own recipe or a
-- shared one.
--
-- Existing rows are not scanned (NOT VALID keys, and the trigger looks at new values only),
-- so applying this cannot fail on stored data and changes no row. A stored cross-owner row
-- is still judged afterwards in one case: PostgreSQL re-checks a key, valid or not, when a
-- row version written earlier in the same transaction is updated again. One UPDATE that
-- leaves the reference alone succeeds; a second UPDATE of that row inside the same
-- transaction fails with 23503, even when it does not touch the reference either. Run the
-- audit queries below before applying and repair what the first four report (set the
-- reference to NULL or to the owner's own parent). Validation is a later owner step: once
-- each query returns no rows, run
--   ALTER TABLE public.meals VALIDATE CONSTRAINT meals_daily_log_owner_fk;
--   ALTER TABLE public.goal_events VALIDATE CONSTRAINT goal_events_goal_plan_owner_fk;
--   ALTER TABLE public.daily_goal_contexts VALIDATE CONSTRAINT daily_goal_contexts_goal_plan_owner_fk;
--   ALTER TABLE public.integration_daily_summaries VALIDATE CONSTRAINT integration_daily_summaries_account_owner_fk;
--
-- Audit queries for existing violations (read-only):
--   SELECT c.id, c.user_id, c.daily_log_id FROM public.meals c
--     LEFT JOIN public.daily_logs p ON p.id = c.daily_log_id
--     WHERE c.daily_log_id IS NOT NULL AND p.user_id IS DISTINCT FROM c.user_id;
--   SELECT c.id, c.user_id, c.goal_plan_id FROM public.goal_events c
--     LEFT JOIN public.goal_plans p ON p.id = c.goal_plan_id
--     WHERE c.goal_plan_id IS NOT NULL AND p.user_id IS DISTINCT FROM c.user_id;
--   SELECT c.id, c.user_id, c.goal_plan_id FROM public.daily_goal_contexts c
--     LEFT JOIN public.goal_plans p ON p.id = c.goal_plan_id
--     WHERE c.goal_plan_id IS NOT NULL AND p.user_id IS DISTINCT FROM c.user_id;
--   SELECT c.id, c.user_id, c.connected_account_id FROM public.integration_daily_summaries c
--     LEFT JOIN public.connected_accounts p ON p.id = c.connected_account_id
--     WHERE c.connected_account_id IS NOT NULL AND p.user_id IS DISTINCT FROM c.user_id;
--   SELECT c.id, c.user_id, c.source_recipe_id FROM public.grocery_items c
--     LEFT JOIN public.recipes p ON p.id = c.source_recipe_id
--     WHERE c.source_recipe_id IS NOT NULL AND p.user_id IS DISTINCT FROM c.user_id AND p.is_public IS NOT TRUE;
--
-- The single-column keys go, as 20261203090200 requires of any key repeated inside a
-- longer one. A stored row the first four queries report is therefore no longer deleted
-- or detached when the other user's parent is deleted: it keeps an id that matches
-- nothing until it is corrected, and the same query still reports it.
DO $$
DECLARE
  redundant record;
BEGIN
  -- This block takes ACCESS EXCLUSIVE on seven tables (daily_logs, goal_plans,
  -- connected_accounts, meals, goal_events, daily_goal_contexts and
  -- integration_daily_summaries), builds three unique indexes under it and keeps every
  -- lock until it commits, so reads and writes of all seven wait for the whole block. The
  -- trigger at the end of the file takes SHARE ROW EXCLUSIVE on grocery_items, which holds
  -- up writes there but not reads. Queued behind a long transaction, any of these would
  -- block its table for everyone behind it meanwhile. Give up instead; a re-run is safe.
  -- The setting lasts for the transaction: it covers the grocery_items trigger when the
  -- file is applied in one transaction, as tools/supabase/apply-migrations.sh does.
  -- Applied statement by statement, that last statement waits without a limit.
  PERFORM set_config('lock_timeout', '5s', true);

  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.daily_logs'::regclass AND conname='daily_logs_id_user_key') THEN
    ALTER TABLE public.daily_logs ADD CONSTRAINT daily_logs_id_user_key UNIQUE(id,user_id);
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.goal_plans'::regclass AND conname='goal_plans_id_user_key') THEN
    ALTER TABLE public.goal_plans ADD CONSTRAINT goal_plans_id_user_key UNIQUE(id,user_id);
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.connected_accounts'::regclass AND conname='connected_accounts_id_user_key') THEN
    ALTER TABLE public.connected_accounts ADD CONSTRAINT connected_accounts_id_user_key UNIQUE(id,user_id);
  END IF;

  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.meals'::regclass AND conname='meals_daily_log_owner_fk') THEN
    ALTER TABLE public.meals ADD CONSTRAINT meals_daily_log_owner_fk FOREIGN KEY(daily_log_id,user_id)
      REFERENCES public.daily_logs(id,user_id) ON DELETE CASCADE NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.goal_events'::regclass AND conname='goal_events_goal_plan_owner_fk') THEN
    ALTER TABLE public.goal_events ADD CONSTRAINT goal_events_goal_plan_owner_fk FOREIGN KEY(goal_plan_id,user_id)
      REFERENCES public.goal_plans(id,user_id) ON DELETE SET NULL (goal_plan_id) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.daily_goal_contexts'::regclass AND conname='daily_goal_contexts_goal_plan_owner_fk') THEN
    ALTER TABLE public.daily_goal_contexts ADD CONSTRAINT daily_goal_contexts_goal_plan_owner_fk FOREIGN KEY(goal_plan_id,user_id)
      REFERENCES public.goal_plans(id,user_id) ON DELETE SET NULL (goal_plan_id) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid='public.integration_daily_summaries'::regclass AND conname='integration_daily_summaries_account_owner_fk') THEN
    ALTER TABLE public.integration_daily_summaries ADD CONSTRAINT integration_daily_summaries_account_owner_fk
      FOREIGN KEY(connected_account_id,user_id)
      REFERENCES public.connected_accounts(id,user_id) ON DELETE SET NULL (connected_account_id) NOT VALID;
  END IF;

  -- Same catalog rule as 20261203090200, limited to the four keys added above.
  FOR redundant IN
    SELECT DISTINCT single.conrelid::regclass AS child, single.conname
      FROM pg_constraint single
      JOIN pg_constraint owner_fk ON owner_fk.contype = 'f'
        AND owner_fk.conrelid = single.conrelid AND owner_fk.confrelid = single.confrelid
        AND owner_fk.oid <> single.oid AND cardinality(owner_fk.conkey) > 1
      WHERE single.contype = 'f' AND cardinality(single.conkey) = 1
        AND owner_fk.conname IN ('meals_daily_log_owner_fk','goal_events_goal_plan_owner_fk',
          'daily_goal_contexts_goal_plan_owner_fk','integration_daily_summaries_account_owner_fk')
        AND single.connamespace = 'public'::regnamespace
        AND EXISTS (
          SELECT FROM unnest(owner_fk.conkey, owner_fk.confkey) AS pair(child_col, parent_col)
          WHERE pair.child_col = single.conkey[1] AND pair.parent_col = single.confkey[1])
  LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', redundant.child, redundant.conname);
  END LOOP;
END $$;

-- Runs with the writer's own rights, so it finds only the recipes row-level security
-- shows that writer: their own and shared ones. With the owner's rights it would answer
-- for whichever user the new row names, before row-level security refuses the row, and
-- so confirm that an id is that user's private recipe. A recipe that does not exist and
-- one the writer may not use fail alike, so the error does not reveal which ids exist or
-- whose they are. A shared recipe that its owner later makes private keeps the references
-- made while it was shared.
CREATE OR REPLACE FUNCTION public.require_usable_source_recipe() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
  IF NEW.source_recipe_id IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' AND NEW.source_recipe_id IS NOT DISTINCT FROM OLD.source_recipe_id
      AND NEW.user_id IS NOT DISTINCT FROM OLD.user_id THEN
    RETURN NEW;
  END IF;
  IF NOT EXISTS (SELECT FROM public.recipes r WHERE r.id = NEW.source_recipe_id
      AND (r.user_id = NEW.user_id OR r.is_public IS TRUE)) THEN
    RAISE EXCEPTION 'insert or update on table "grocery_items" violates the source recipe owner rule'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.require_usable_source_recipe() FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE TRIGGER require_usable_source_recipe BEFORE INSERT OR UPDATE OF source_recipe_id,user_id
  ON public.grocery_items FOR EACH ROW EXECUTE FUNCTION public.require_usable_source_recipe();
