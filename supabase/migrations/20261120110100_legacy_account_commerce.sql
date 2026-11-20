-- Apply only where the archived Phase 7 schema exists. Preserve all existing links,
-- reservations and entitlements. The root schema does not install native commerce.
do $migration$
begin
  if to_regprocedure('public.link_marketing_signup_to_user(uuid,text)') is not null then
    create or replace function public.link_marketing_signup_to_user(target_user_id uuid, target_email text)
    returns table (user_id uuid, email text, source text, linked_at timestamptz, founding100_position integer)
    language plpgsql security definer set search_path = '' as $fn$
    declare
      account_email text;
      founder_owner uuid;
    begin
      if auth.uid() is null or auth.uid() is distinct from target_user_id then
        raise exception 'Account verification required' using errcode = '42501';
      end if;
      -- Use Auth's current confirmed identity, including pending email changes.
      select lower(btrim(u.email)) into account_email from auth.users u
        where u.id = target_user_id and u.email_confirmed_at is not null
          and coalesce(u.email_change, '') = '' for share;
      if nullif(account_email, '') is null or account_email is distinct from lower(btrim(target_email)) then
        raise exception 'Account verification required' using errcode = '42501';
      end if;

      insert into public.marketing_signups as m(email, source, auth_user_id, linked_at, metadata)
        values (account_email, 'ios_account', target_user_id, now(), '{"link_source":"ios_account"}')
        on conflict (normalized_email) do update set auth_user_id = excluded.auth_user_id,
          linked_at = coalesce(m.linked_at, excluded.linked_at)
          where m.auth_user_id is null or m.auth_user_id = excluded.auth_user_id;
      if not found then raise exception 'Existing ownership conflict' using errcode = '42501'; end if;
      select f.auth_user_id into founder_owner from public.founders_100 f
        where f.normalized_email = account_email for update;
      if found and founder_owner is not null and founder_owner <> target_user_id then
        raise exception 'Existing ownership conflict' using errcode = '42501';
      end if;
      update public.founders_100 f set auth_user_id = target_user_id, linked_at = now(), updated_at = now()
        where f.normalized_email = account_email and f.auth_user_id is null;
      update public.founding100_reservations r set email = account_email where r.user_id = target_user_id;

      return query select target_user_id, account_email, m.source, m.linked_at, r.position
        from public.marketing_signups m left join public.founding100_reservations r on r.user_id = target_user_id
        where m.normalized_email = account_email;
    end
    $fn$;
    drop policy if exists marketing_linked_owner on public.marketing_signups;
    create policy marketing_linked_owner on public.marketing_signups as restrictive for select
      to authenticated using (auth_user_id = (select auth.uid()));
    drop policy if exists marketing_founders_owner on public.founders_100;
    create policy marketing_founders_owner on public.founders_100 as restrictive for select
      to authenticated using (auth_user_id = (select auth.uid()));
  end if;

  if to_regprocedure('public.reserve_founding100(uuid,text)') is not null then
    create or replace function public.reserve_founding100(target_user_id uuid, target_email text)
    returns public.founding100_reservations language plpgsql security definer set search_path = '' as $fn$
    declare
      reservation public.founding100_reservations;
      account_email text;
      next_position integer;
    begin
      select lower(btrim(u.email)) into account_email from auth.users u where u.id = auth.uid()
        and u.id = target_user_id and u.email_confirmed_at is not null and coalesce(u.email_change, '') = '';
      if nullif(account_email, '') is null or account_email is distinct from lower(btrim(target_email)) then
        raise exception 'Account verification required' using errcode = '42501';
      end if;
      perform pg_advisory_xact_lock(hashtext('fuelwell_founding100_reservations'));
      select * into reservation from public.founding100_reservations where user_id = target_user_id;
      if found then return reservation; end if;
      select pos into next_position from generate_series(1,100) pos
        where not exists (select 1 from public.founding100_reservations r where r.position = pos)
        order by pos limit 1;
      if next_position is null then raise exception 'Founding 100 is sold out'; end if;
      insert into public.founding100_reservations(user_id, email, position)
        values (target_user_id, account_email, next_position) returning * into reservation;
      return reservation;
    end
    $fn$;
  end if;

  if to_regclass('public.subscription_validation_events') is not null then
    -- Existing conflicting event IDs stop migration for owner reconciliation.
    create unique index if not exists subscription_provider_event_key
      on public.subscription_validation_events(provider, environment, provider_event_id);
    create or replace function public.record_subscription_validation_event(
      target_user_id uuid, target_provider text, target_product_id text, target_environment text,
      target_entitlement_tier text, target_provider_customer_id text default null,
      target_provider_event_id text default null, target_metadata jsonb default '{}'::jsonb
    ) returns public.subscription_validation_events language plpgsql security definer set search_path = '' as $fn$
    declare
      event public.subscription_validation_events;
    begin
      if coalesce(auth.jwt()->>'role','') <> 'service_role' or target_provider not in ('stripe','revenue_cat')
         or nullif(btrim(target_provider_event_id),'') is null then
        raise exception 'Verified provider event required' using errcode = '42501';
      end if;
      insert into public.subscription_validation_events(user_id,provider,product_id,environment,
        entitlement_tier,provider_customer_id,provider_event_id,metadata)
      values(target_user_id,target_provider,target_product_id,target_environment,target_entitlement_tier,
        target_provider_customer_id,target_provider_event_id,coalesce(target_metadata,'{}'::jsonb))
      on conflict (provider,environment,provider_event_id) do nothing returning * into event;
      if not found then
        select * into strict event from public.subscription_validation_events e where
          e.provider = target_provider and e.environment = target_environment and e.provider_event_id = target_provider_event_id;
        if event.user_id is distinct from target_user_id or event.product_id is distinct from target_product_id
          or event.entitlement_tier is distinct from target_entitlement_tier
          or event.provider_customer_id is distinct from target_provider_customer_id then
          raise exception 'Provider event identity conflict' using errcode = '23514';
        end if;
        return event;
      end if;
      if target_environment = 'production' then
        insert into public.subscription_entitlements(user_id,tier,product_id,provider,
          provider_customer_id,provider_entitlement_id,is_active,validated_at)
          values(target_user_id,target_entitlement_tier,target_product_id,target_provider,
            target_provider_customer_id,target_provider_event_id,true,event.validated_at)
          on conflict(user_id) do update set tier = excluded.tier, product_id = excluded.product_id,
            provider = excluded.provider, provider_customer_id = excluded.provider_customer_id,
            provider_entitlement_id = excluded.provider_entitlement_id, is_active = true,
            validated_at = excluded.validated_at, updated_at = now();
      end if;
      return event;
    end
    $fn$;
    revoke all on function public.record_subscription_validation_event(uuid,text,text,text,text,text,text,jsonb)
      from public, anon, authenticated;
    grant execute on function public.record_subscription_validation_event(uuid,text,text,text,text,text,text,jsonb)
      to service_role;
  end if;
end
$migration$;
