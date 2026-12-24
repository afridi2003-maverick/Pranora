-- ============================================================
-- Real calls between a pet owner and a vet
--
-- The call screen never connected two people, and a call could only belong to a clinic
-- booking. A call now belongs to an online consultation or an online booking. The two
-- people exchange connection details on the private Realtime channel call:<session id>.
-- Sound and picture go directly between them and are never stored.
-- ============================================================

alter table public.call_sessions alter column booking_id drop not null;
alter table public.call_sessions
  add column if not exists consultation_id uuid references public.online_consultations(id) on delete cascade,
  add column if not exists owner_joined_at timestamptz,
  add column if not exists vet_joined_at timestamptz;
alter table public.call_sessions
  add constraint call_sessions_target_check check (num_nonnulls(booking_id, consultation_id) = 1);

create index if not exists call_sessions_consultation_id_fk_idx
  on public.call_sessions (consultation_id);
create unique index if not exists call_sessions_one_open_per_consult
  on public.call_sessions (consultation_id)
  where consultation_id is not null and status in ('pending', 'active');

-- A participant could rewrite any column, including who the other person is
drop policy if exists "call_sessions: participants can update" on public.call_sessions;

-- ------------------------------------------------------------
-- What the caller may know about a call, and whether it is open now
-- ------------------------------------------------------------
create or replace function public.get_call_info(
  p_consultation_id uuid default null,
  p_booking_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_owner uuid;
  v_vet_id uuid;
  v_vet public.vets;
  v_pet_id uuid;
  v_role text;
  v_type text := 'video';
  v_starts timestamptz;
  v_ready boolean;
  v_done boolean;
  v_is_vet_side boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if num_nonnulls(p_consultation_id, p_booking_id) <> 1 then
    raise exception 'Choose one consultation or booking';
  end if;

  if p_consultation_id is not null then
    select owner_user_id, vet_id, pet_id, call_mode, scheduled_at,
           status in ('confirmed', 'in_call'), status in ('completed', 'cancelled')
    into v_owner, v_vet_id, v_pet_id, v_type, v_starts, v_ready, v_done
    from public.online_consultations where id = p_consultation_id;
    select * into v_vet from public.vets where id = v_vet_id;
    v_is_vet_side := v_vet.user_id = v_uid;
  else
    select b.owner_id, b.vet_id, b.pet_id, b.starts_at,
           b.status in ('confirmed', 'in_progress'),
           b.status not in ('pending', 'confirmed', 'in_progress'),
           public.can_manage_booking(b.location_id, b.vet_id)
    into v_owner, v_vet_id, v_pet_id, v_starts, v_ready, v_done, v_is_vet_side
    from public.bookings b where b.id = p_booking_id and b.type = 'online';
    select * into v_vet from public.vets where id = v_vet_id;
  end if;

  v_role := case when v_owner = v_uid then 'owner' when v_is_vet_side then 'vet' end;
  -- The same answer for a missing call and for someone else's
  if v_role is null then
    raise exception 'Call not found' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'role', v_role,
    'callType', v_type,
    'scheduledAt', v_starts,
    'ownerName', (select full_name from public.profiles where id = v_owner),
    'vetNameBn', v_vet.full_name_bn,
    'vetNameEn', v_vet.full_name_en,
    'petName', (select name from public.pets where id = v_pet_id),
    -- Keep in step with canJoinVisitCall in packages/api
    'state', case
      when v_done then 'over'
      when not coalesce(v_ready, false) then 'not_confirmed'
      when v_starts is null or now() < v_starts - interval '10 minutes' then 'early'
      when now() > v_starts + interval '60 minutes' then 'over'
      else 'open'
    end
  );
end;
$$;

-- ------------------------------------------------------------
-- Enter the room. The first person in makes it, and the other one is told.
-- ------------------------------------------------------------
create or replace function public.join_call(
  p_consultation_id uuid default null,
  p_booking_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_info jsonb;
  v_role text;
  v_owner uuid;
  v_vet_user uuid;
  v_other uuid;
  v_first_time boolean;
  v_session public.call_sessions;
begin
  -- Two people pressing Join together must land in one room
  perform 1 from public.online_consultations where id = p_consultation_id for update;
  perform 1 from public.bookings where id = p_booking_id for update;

  v_info := public.get_call_info(p_consultation_id, p_booking_id);
  if v_info->>'state' <> 'open' then
    raise exception 'Call is not open: %', v_info->>'state';
  end if;
  if exists (
    select 1 from public.profiles
    where id = v_uid and (is_blocked or account_status <> 'active')
  ) then
    raise exception 'This account is suspended or blocked' using errcode = '42501';
  end if;
  v_role := v_info->>'role';

  select x.owner_id, v.user_id into v_owner, v_vet_user
  from (
    select owner_user_id as owner_id, vet_id from public.online_consultations where id = p_consultation_id
    union all
    select owner_id, vet_id from public.bookings where id = p_booking_id
  ) x
  left join public.vets v on v.id = x.vet_id;

  select * into v_session from public.call_sessions
  where (consultation_id = p_consultation_id or booking_id = p_booking_id)
    and status in ('pending', 'active')
    and (owner_joined_at is not null or vet_joined_at is not null)
  order by created_at desc limit 1;

  if v_session.id is null then
    insert into public.call_sessions (
      booking_id, consultation_id, call_type, status, room_name,
      initiated_by_user_id, owner_user_id, vet_user_id
    ) values (
      p_booking_id, p_consultation_id, v_info->>'callType', 'pending',
      'pranora-' || replace(gen_random_uuid()::text, '-', ''), v_uid, v_owner, v_vet_user
    )
    returning * into v_session;
  end if;

  v_first_time := case when v_role = 'owner'
    then v_session.owner_joined_at is null else v_session.vet_joined_at is null end;

  update public.call_sessions
  set owner_joined_at = case when v_role = 'owner' then coalesce(owner_joined_at, now()) else owner_joined_at end,
      vet_joined_at = case when v_role = 'vet' then coalesce(vet_joined_at, now()) else vet_joined_at end,
      -- Clinic staff may take the call in place of the vet
      vet_user_id = case when v_role = 'vet' then v_uid else vet_user_id end,
      updated_at = now()
  where id = v_session.id
  returning * into v_session;

  if v_session.status = 'pending'
     and v_session.owner_joined_at is not null and v_session.vet_joined_at is not null then
    update public.call_sessions set status = 'active', started_at = now()
    where id = v_session.id returning * into v_session;
    update public.online_consultations
    set status = 'in_call', call_session_id = v_session.id, updated_at = now()
    where id = p_consultation_id;
  elsif v_first_time then
    v_other := case when v_role = 'owner' then v_session.vet_user_id else v_session.owner_user_id end;
    if v_other is not null then
      insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
      values (
        v_other,
        case when v_role = 'owner' then 'রোগীর মালিক কলে অপেক্ষা করছেন' else 'চিকিৎসক কলে অপেক্ষা করছেন' end,
        case when v_role = 'owner' then 'A pet owner is waiting in the call' else 'Your vet is waiting in the call' end,
        'এখনই কলে যোগ দিন।',
        'Join the call now.',
        jsonb_strip_nulls(jsonb_build_object(
          'type', 'call_waiting', 'consultationId', p_consultation_id, 'bookingId', p_booking_id)),
        'in_app'
      );
    end if;
  end if;

  return v_info || jsonb_build_object('sessionId', v_session.id);
end;
$$;

-- ------------------------------------------------------------
-- Leave the room, or finish the consultation. Only the vet can finish it, so an owner
-- whose line drops can come back.
-- ------------------------------------------------------------
create or replace function public.leave_call(p_call_session_id uuid, p_finish boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session public.call_sessions;
begin
  select * into v_session from public.call_sessions
  where id = p_call_session_id and v_uid in (owner_user_id, vet_user_id)
  for update;
  if v_session.id is null then
    raise exception 'Call not found' using errcode = '42501';
  end if;
  if v_session.status <> 'active' then
    return;
  end if;
  if p_finish and v_session.vet_user_id is distinct from v_uid then
    raise exception 'Only the vet can finish the consultation' using errcode = '42501';
  end if;

  update public.call_sessions
  set ended_at = now(),
      duration_seconds = extract(epoch from now() - started_at)::integer,
      status = case when p_finish then 'ended' else status end,
      updated_at = now()
  where id = v_session.id;

  if p_finish then
    update public.online_consultations set status = 'completed', updated_at = now()
    where id = v_session.consultation_id and status = 'in_call';
  end if;
end;
$$;

-- Rooms nobody finished: closed once the visit is long past
create or replace function public.close_stale_calls()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  with closed as (
    update public.call_sessions s
    set status = case when s.started_at is null then 'missed' else 'ended' end,
        ended_at = coalesce(s.ended_at, now()),
        updated_at = now()
    where s.status in ('pending', 'active')
      and (s.owner_joined_at is not null or s.vet_joined_at is not null)
      and s.created_at < now() - interval '3 hours'
    returning s.consultation_id, s.status
  )
  update public.online_consultations c
  set status = 'completed', updated_at = now()
  from closed
  where c.id = closed.consultation_id and closed.status = 'ended' and c.status = 'in_call';
end;
$$;

revoke execute on function public.get_call_info(uuid, uuid) from public, anon;
revoke execute on function public.join_call(uuid, uuid) from public, anon;
revoke execute on function public.leave_call(uuid, boolean) from public, anon;
revoke execute on function public.close_stale_calls() from public, anon, authenticated;
grant execute on function public.get_call_info(uuid, uuid) to authenticated, service_role;
grant execute on function public.join_call(uuid, uuid) to authenticated, service_role;
grant execute on function public.leave_call(uuid, boolean) to authenticated, service_role;
grant execute on function public.close_stale_calls() to service_role;

select cron.schedule('close-stale-calls', '*/15 * * * *', $$select public.close_stale_calls()$$);

-- ------------------------------------------------------------
-- Only the two people in an open call can read or write its private channel
-- ------------------------------------------------------------
create or replace function public.can_use_call_channel(p_topic text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case when p_topic ~ '^call:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then exists (
    select 1 from public.call_sessions
    where id = substr(p_topic, 6)::uuid
      and status in ('pending', 'active')
      and auth.uid() in (owner_user_id, vet_user_id)
  ) else false end;
$$;

revoke execute on function public.can_use_call_channel(text) from public, anon;
grant execute on function public.can_use_call_channel(text) to authenticated, service_role;

do $$
begin
  -- Supabase creates this table when Realtime starts, which a bare local database may not have done
  if to_regclass('realtime.messages') is null then
    raise warning 'realtime.messages is missing: calls will not connect until these policies exist';
    return;
  end if;
  execute 'drop policy if exists "calls: participants listen" on realtime.messages';
  execute 'drop policy if exists "calls: participants send" on realtime.messages';
  execute $p$create policy "calls: participants listen" on realtime.messages
    for select to authenticated
    using (extension = 'broadcast' and public.can_use_call_channel((select realtime.topic())))$p$;
  execute $p$create policy "calls: participants send" on realtime.messages
    for insert to authenticated
    with check (extension = 'broadcast' and public.can_use_call_channel((select realtime.topic())))$p$;
end;
$$;
