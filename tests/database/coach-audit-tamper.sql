-- The Coach audit log cannot be edited, deleted or truncated by any client or service role,
-- is readable only by its owner, and is removed only with its account. Rolls back with the fixture.
BEGIN;
DO $$
DECLARE
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  conv_a uuid := gen_random_uuid(); conv_b uuid := gen_random_uuid();
  row_a uuid; n int; denied int := 0; r text;
BEGIN
  INSERT INTO auth.users(id,email) VALUES(a,'probe-a@example.invalid'),(b,'probe-b@example.invalid');
  INSERT INTO public.coach_conversations(id,user_id) VALUES(conv_a,a),(conv_b,b);
  SET LOCAL ROLE service_role;
  INSERT INTO public.coach_audit(user_id,tool,result_summary) VALUES(a,'probe','mutation-saved'),(b,'probe','mutation-saved');
  RESET ROLE;
  SELECT id INTO row_a FROM public.coach_audit WHERE user_id=a;
  -- owner A reads own, not B
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  SELECT count(*) INTO n FROM public.coach_audit WHERE user_id=a; IF n<>1 THEN RAISE EXCEPTION 'owner cannot read own audit (%)',n; END IF;
  SELECT count(*) INTO n FROM public.coach_audit WHERE user_id=b; IF n<>0 THEN RAISE EXCEPTION 'owner reads foreign audit (%)',n; END IF;
  BEGIN UPDATE public.coach_audit SET result_summary='forged' WHERE id=row_a; RAISE EXCEPTION 'AUTH UPDATE ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN denied:=denied+1; END;
  BEGIN DELETE FROM public.coach_audit WHERE id=row_a; RAISE EXCEPTION 'AUTH DELETE ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN denied:=denied+1; END;
  BEGIN INSERT INTO public.coach_audit(user_id,tool,result_summary) VALUES(a,'forged','x'); RAISE EXCEPTION 'AUTH INSERT ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN denied:=denied+1; END;
  BEGIN TRUNCATE public.coach_audit; RAISE EXCEPTION 'AUTH TRUNCATE ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN denied:=denied+1; END;
  RESET ROLE;
  SET LOCAL ROLE service_role;
  BEGIN UPDATE public.coach_audit SET result_summary='forged' WHERE id=row_a; RAISE EXCEPTION 'SERVICE UPDATE ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN denied:=denied+1; END;
  BEGIN DELETE FROM public.coach_audit WHERE id=row_a; RAISE EXCEPTION 'SERVICE DELETE ALLOWED';
  EXCEPTION WHEN insufficient_privilege THEN denied:=denied+1; END;
  RESET ROLE;
  SET LOCAL ROLE anon;
  SELECT count(*) INTO n FROM public.coach_audit; IF n<>0 THEN RAISE EXCEPTION 'anon reads audit (%)',n; END IF;
  RESET ROLE;
  IF (SELECT result_summary FROM public.coach_audit WHERE id=row_a)<>'mutation-saved' THEN RAISE EXCEPTION 'row changed'; END IF;
  IF denied<>6 THEN RAISE EXCEPTION 'expected 6 denials got %',denied; END IF;
  -- documented deletion workflow: account removal cascades the owner's audit rows only
  DELETE FROM auth.users WHERE id=a;
  IF EXISTS(SELECT FROM public.coach_audit WHERE user_id=a) OR NOT EXISTS(SELECT FROM public.coach_audit WHERE user_id=b) THEN
    RAISE EXCEPTION 'account deletion cascade wrong'; END IF;
  RAISE NOTICE 'PROBE audit-tamper OK (6 denials, owner-only read, cascade)';
END $$;
ROLLBACK;
