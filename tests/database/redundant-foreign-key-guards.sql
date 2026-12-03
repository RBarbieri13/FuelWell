-- 20261203090200 drops a single-column foreign key only when a longer key on the same
-- columns does everything the single one does. Each table below pairs one single key with
-- one longer key that falls short in exactly one way; those single keys must stay. The
-- two pairs that match in every way lose their single key. Rolls back.
BEGIN;
CREATE TABLE public.fk_guard_parent (id uuid PRIMARY KEY, owner uuid NOT NULL, UNIQUE (id, owner));
CREATE FUNCTION pg_temp.guard_case(name text, owner_null text, single_rule text, covering_rule text, extra text DEFAULT '')
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('CREATE TABLE public.%I (parent_id uuid, owner uuid %s %s)', name, owner_null, extra);
  EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (parent_id) REFERENCES public.fk_guard_parent(id) %s',
    name, name || '_single', single_rule);
  EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (parent_id, owner) REFERENCES public.fk_guard_parent(id, owner) %s',
    name, name || '_covering', covering_rule);
END $$;
DO $$
BEGIN
  PERFORM pg_temp.guard_case('fk_guard_set_null_under_cascade', 'NOT NULL', 'ON DELETE SET NULL', 'ON DELETE CASCADE');
  PERFORM pg_temp.guard_case('fk_guard_cascade_under_no_action', 'NOT NULL', 'ON DELETE CASCADE', '');
  PERFORM pg_temp.guard_case('fk_guard_update_cascade_under_no_action', 'NOT NULL', 'ON UPDATE CASCADE', '');
  PERFORM pg_temp.guard_case('fk_guard_covering_not_valid', 'NOT NULL', 'ON DELETE CASCADE', 'ON DELETE CASCADE NOT VALID');
  PERFORM pg_temp.guard_case('fk_guard_covering_deferred', 'NOT NULL', 'ON DELETE CASCADE', 'ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED');
  PERFORM pg_temp.guard_case('fk_guard_nullable_companion', 'NULL', 'ON DELETE CASCADE', 'ON DELETE CASCADE');
  PERFORM pg_temp.guard_case('fk_guard_companion_tie_not_valid', 'NULL', 'ON DELETE CASCADE', 'ON DELETE CASCADE');
  ALTER TABLE public.fk_guard_companion_tie_not_valid
    ADD CONSTRAINT tie CHECK (parent_id IS NULL OR owner IS NOT NULL) NOT VALID;
  PERFORM pg_temp.guard_case('fk_guard_set_null_other_column', 'NULL', 'ON DELETE SET NULL', 'ON DELETE SET NULL (owner)',
    ', CHECK (parent_id IS NULL OR owner IS NOT NULL)');
  PERFORM pg_temp.guard_case('fk_guard_identical', 'NOT NULL', 'ON DELETE CASCADE', 'ON DELETE CASCADE');
  PERFORM pg_temp.guard_case('fk_guard_identical_tied_companion', 'NULL', 'ON DELETE SET NULL', 'ON DELETE SET NULL (parent_id)',
    ', CHECK (parent_id IS NULL OR owner IS NOT NULL)');
END $$;

-- With the nullable companion the longer key really does let an orphan in, so the single
-- key is the only thing refusing it.
DO $$
BEGIN
  BEGIN
    INSERT INTO public.fk_guard_nullable_companion(parent_id, owner) VALUES (gen_random_uuid(), NULL);
    RAISE EXCEPTION 'The fixture is wrong: an orphan row was accepted while the single key existed';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;

\ir ../../supabase/migrations/20261203090200_drop_redundant_single_column_fks.sql

DO $$
DECLARE
  kept text; expected text := 'fk_guard_cascade_under_no_action_single,fk_guard_companion_tie_not_valid_single,'
    'fk_guard_covering_deferred_single,fk_guard_covering_not_valid_single,fk_guard_nullable_companion_single,'
    'fk_guard_set_null_other_column_single,fk_guard_set_null_under_cascade_single,fk_guard_update_cascade_under_no_action_single';
BEGIN
  SELECT string_agg(conname, ',' ORDER BY conname) INTO kept FROM pg_constraint
    WHERE contype = 'f' AND conname LIKE 'fk\_guard\_%\_single';
  IF kept IS DISTINCT FROM expected THEN
    RAISE EXCEPTION E'Single keys left after the migration:\n%\nexpected:\n%', kept, expected;
  END IF;
  IF (SELECT count(*) FROM pg_constraint WHERE contype = 'f' AND conname LIKE 'fk\_guard\_%\_covering') <> 10 THEN
    RAISE EXCEPTION 'A longer key was dropped';
  END IF;
  BEGIN
    INSERT INTO public.fk_guard_nullable_companion(parent_id, owner) VALUES (gen_random_uuid(), NULL);
    RAISE EXCEPTION 'An orphan row is accepted after the migration';
  EXCEPTION WHEN foreign_key_violation THEN NULL; END;
END $$;
ROLLBACK;
