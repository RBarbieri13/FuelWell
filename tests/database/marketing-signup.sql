-- Disposable database, fictitious contacts, no external email.
begin;
set local role service_role;
do $$
declare
  first_job jsonb;
  duplicate jsonb;
  response jsonb;
  i integer;
begin
  first_job := public.capture_marketing_signup('first@example.invalid','First','founders-100',repeat('a',64),repeat('b',64));
  duplicate := public.capture_marketing_signup('first@example.invalid','First','founders-100',repeat('a',64),repeat('b',64));
  if first_job->>'delivery_id' is null or duplicate->>'delivery_id' is not null or (select count(*) from public.founders_100) <> 1 then
    raise exception 'expected one welcome job for a new founder';
  end if;
  perform public.capture_marketing_signup('first@example.invalid','First','signup',repeat('c',64),repeat('b',64));
  response := public.capture_marketing_signup('first@example.invalid','First','signup',repeat('d',64),repeat('b',64));
  if response->>'limited' <> 'true' then raise exception 'recipient quota missing'; end if;
  for i in 1..21 loop
    response := public.capture_marketing_signup(i || '@example.invalid',null,'signup',repeat('e',64),lpad(to_hex(i),64,'0'));
    if (response->>'limited')::boolean <> (i > 20) then raise exception 'caller quota incorrect'; end if;
  end loop;
end $$;
set local role anon;
do $$
begin
  if public.founders_claimed_count() <> 1 then raise exception 'public founder count incorrect'; end if;
  if has_column_privilege('anon','public.founders_100','email','INSERT') or
     has_column_privilege('anon','public.signups','email','INSERT') or
     has_column_privilege('anon','public.signups','email','SELECT') or
     has_function_privilege('anon','public.capture_marketing_signup(text,text,text,text,text)','EXECUTE') then
    raise exception 'public role retained private capture privileges';
  end if;
end $$;
set local role authenticated;
do $$ begin
  if exists (select 1 from public.founders_100) then raise exception 'unrelated account could read a founder'; end if;
end $$;
rollback;
