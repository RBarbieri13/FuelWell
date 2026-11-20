-- Disposable Storage metadata and two synthetic owners. Provider API byte removal
-- is covered by the route tests and must also be exercised on hosted staging.
begin;
insert into auth.users(id,email) values
 ('e0000000-0000-4000-8000-000000000001','delete@example.invalid'),
 ('e0000000-0000-4000-8000-000000000002','retain@example.invalid');
insert into public.coach_conversations(id,user_id)
  select id,id from auth.users where email in ('delete@example.invalid','retain@example.invalid');
insert into public.coach_workout_drafts(user_id,conversation_id,state,expires_at)
  select id,id,jsonb_build_object('draft_owner',email),now()+interval '1 hour' from auth.users
    where email in ('delete@example.invalid','retain@example.invalid');
insert into public.coach_tool_receipts(user_id,request_id,conversation_id,tool,input_hash,result,expires_at)
  select id,gen_random_uuid(),id,'start_workout_session','fixture','{}',now()+interval '1 hour'
  from auth.users where email in ('delete@example.invalid','retain@example.invalid');
insert into storage.objects(bucket_id,name) values
 ('coach-artifacts','e0000000-0000-4000-8000-000000000001/chat/document.txt'),
 ('coach-artifacts','e0000000-0000-4000-8000-000000000002/chat/document.txt');
set local role authenticated;
set local request.jwt.claims = '{"sub":"e0000000-0000-4000-8000-000000000001"}';
insert into public.account_delete_confirmation_uses(nonce_hash,user_id,expires_at)
  values('fixture-confirmation',auth.uid(),now()+interval '10 minutes');
do $$ begin
  if jsonb_array_length(public.own_additional_export_records()->'coach_workout_drafts') <> 1 or
     public.own_additional_export_records()#>>'{coach_workout_drafts,0,state,draft_owner}' <> 'delete@example.invalid'
     or public.own_additional_export_records() ? 'coach_tool_receipts'
     or not public.can_write_coach_object() or
     (select count(*) from public.own_coach_object_paths()) <> 1 or
     (select path from public.own_coach_object_paths()) <> auth.uid()::text || '/chat/document.txt' or
     has_function_privilege('authenticated','public.delete_own_account()','execute') or
     has_function_privilege('authenticated','public.finish_confirmed_account_deletion(uuid,text)','execute') then
    raise exception 'account storage lifecycle grants or scope invalid';
  end if;
end $$;
set local role service_role;
do $$ begin
  begin
    perform public.finish_confirmed_account_deletion('e0000000-0000-4000-8000-000000000001','fixture-confirmation');
    raise exception 'early completion' using errcode='23514';
  exception when raise_exception then
    if sqlerrm <> 'Storage cleanup incomplete' then raise; end if;
  end;
end $$;
reset role;
-- Simulate the provider having removed the owned blob and its metadata.
delete from storage.objects where name = 'e0000000-0000-4000-8000-000000000001/chat/document.txt';
set local role service_role;
select public.finish_confirmed_account_deletion('e0000000-0000-4000-8000-000000000001','fixture-confirmation');
set local role authenticated;
do $$ begin
  if public.can_write_coach_object() then raise exception 'stale session allows upload'; end if;
end $$;
reset role;
do $$ begin
  if exists(select from auth.users where id='e0000000-0000-4000-8000-000000000001')
    or exists(select from public.coach_workout_drafts where user_id='e0000000-0000-4000-8000-000000000001')
    or exists(select from public.coach_tool_receipts where user_id='e0000000-0000-4000-8000-000000000001')
    or not exists(select from public.coach_workout_drafts where user_id='e0000000-0000-4000-8000-000000000002')
    or exists(select from public.account_delete_confirmation_uses where nonce_hash='fixture-confirmation')
    or not exists(select from auth.users where id='e0000000-0000-4000-8000-000000000002')
    or not exists(select from storage.objects where name='e0000000-0000-4000-8000-000000000002/chat/document.txt')
  then raise exception 'account deletion or isolation failed'; end if;
end $$;
rollback;
