-- Storage bytes must be removed through its API before finalizing SQL deletion.
create function public.own_coach_object_paths(after_path text default '')
returns table(path text) language sql stable security definer set search_path = '' as $$
  select o.name from storage.objects o where o.bucket_id = 'coach-artifacts'
    and split_part(o.name,'/',1) = auth.uid()::text and o.name > after_path
    order by o.name limit 100
$$;
revoke all on function public.own_coach_object_paths(text) from public, anon;
grant execute on function public.own_coach_object_paths(text) to authenticated;

-- Serialize final deletion against authenticated uploads, including concurrent
-- requests using a still-valid JWT after the Auth record has been deleted.
create function public.can_write_coach_object() returns boolean language plpgsql
security definer set search_path = '' as $$
begin
  perform 1 from auth.users where id = auth.uid() for key share;
  return found;
end;
$$;
revoke all on function public.can_write_coach_object() from public, anon;
grant execute on function public.can_write_coach_object() to authenticated;
create policy coach_object_owner_exists_insert on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'coach-artifacts' or (select public.can_write_coach_object()));
create policy coach_object_owner_exists_update on storage.objects as restrictive for update to authenticated
  with check (bucket_id <> 'coach-artifacts' or (select public.can_write_coach_object()));

revoke all on function public.delete_own_account() from public, anon, authenticated, service_role;
create function public.finish_confirmed_account_deletion(account_id uuid, confirmation_hash text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from auth.users where id = account_id for update;
  if not found or not exists(select from public.account_delete_confirmation_uses c
      where c.user_id = account_id and c.nonce_hash = confirmation_hash and c.expires_at > now()) then
    raise exception 'Fresh confirmation required' using errcode='42501';
  end if;
  if exists(select from storage.objects o where o.bucket_id = 'coach-artifacts'
      and split_part(o.name,'/',1) = account_id::text) then
    raise exception 'Storage cleanup incomplete';
  end if;
  delete from public.foods where created_by = account_id;
  if to_regclass('public.marketing_signups') is not null then
    delete from public.marketing_signups where auth_user_id = account_id;
  end if;
  delete from public.founders_100 f where to_jsonb(f)->>'auth_user_id' = account_id::text;
  delete from auth.users where id = account_id;
  return found;
end;
$$;
revoke all on function public.finish_confirmed_account_deletion(uuid,text) from public, anon, authenticated;
grant execute on function public.finish_confirmed_account_deletion(uuid,text) to service_role;

-- Export user-facing state without exposing private mutation, undo or payment
-- validation payloads. Native commerce tables exist only on some installations.
create function public.own_additional_export_records() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
  result jsonb;
begin
  if owner is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select jsonb_build_object('coach_workout_drafts', coalesce(jsonb_agg(
      jsonb_build_object('conversation_id',d.conversation_id,'state',d.state,'expires_at',d.expires_at)
      order by d.conversation_id),'[]'::jsonb))
    into result from public.coach_workout_drafts d where d.user_id = owner;
  result := result || jsonb_build_object('founders_100',
    coalesce((select jsonb_agg(to_jsonb(f)) from public.founders_100 f where to_jsonb(f)->>'auth_user_id'=owner::text),'[]'::jsonb));
  if to_regclass('public.marketing_signups') is not null then
    result := result || jsonb_build_object('marketing_signups',
      coalesce((select jsonb_agg(to_jsonb(m) - 'metadata') from public.marketing_signups m where m.auth_user_id=owner),'[]'::jsonb));
  end if;
  if to_regclass('public.founding100_reservations') is not null then
    result := result || jsonb_build_object('founding100_reservations',
      coalesce((select jsonb_agg(to_jsonb(r)) from public.founding100_reservations r where r.user_id=owner),'[]'::jsonb));
  end if;
  if to_regclass('public.subscription_entitlements') is not null then
    result := result || jsonb_build_object('subscription_entitlements',
      coalesce((select jsonb_agg(to_jsonb(e) - 'provider_customer_id' - 'provider_entitlement_id')
        from public.subscription_entitlements e where e.user_id=owner),'[]'::jsonb));
  end if;
  return result;
end;
$$;
revoke all on function public.own_additional_export_records() from public, anon;
grant execute on function public.own_additional_export_records() to authenticated;
