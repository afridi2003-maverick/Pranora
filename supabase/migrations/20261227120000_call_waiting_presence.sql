-- ============================================================
-- Knowing who is in the call room now
--
-- The room only remembered that someone had joined once. A person who left and came back while
-- the other had not arrived was waiting without anyone being told. An open call now reports
-- itself every 30 seconds, and a side that has been silent for 90 seconds counts as gone.
-- ============================================================

alter table public.call_sessions
  add column if not exists owner_seen_at timestamptz,
  add column if not exists vet_seen_at timestamptz,
  add column if not exists waiting_notice_at timestamptz;

-- ------------------------------------------------------------
-- One side is in the room. The call starts when both are there together.
-- For the functions below only.
-- ------------------------------------------------------------
create or replace function public.mark_call_presence(p_call_session_id uuid, p_role text)
returns public.call_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session public.call_sessions;
begin
  update public.call_sessions
  set owner_seen_at = case when p_role = 'owner' then now() else owner_seen_at end,
      vet_seen_at = case when p_role = 'vet' then now() else vet_seen_at end,
      updated_at = now()
  where id = p_call_session_id and status in ('pending', 'active')
  returning * into v_session;

  if v_session.status = 'pending'
     and v_session.owner_seen_at > now() - interval '90 seconds'
     and v_session.vet_seen_at > now() - interval '90 seconds' then
    update public.call_sessions set status = 'active', started_at = now()
    where id = v_session.id returning * into v_session;
    update public.online_consultations
    set status = 'in_call', call_session_id = v_session.id, updated_at = now()
    where id = v_session.consultation_id and status in ('confirmed', 'in_call');
  end if;
  return v_session;
end;
$$;

revoke all on function public.mark_call_presence(uuid, text) from public, anon, authenticated;

-- ------------------------------------------------------------
-- Sent by an open call every 30 seconds
-- ------------------------------------------------------------
create or replace function public.touch_call(p_call_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session public.call_sessions;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  select * into v_session from public.call_sessions
  where id = p_call_session_id and v_uid in (owner_user_id, vet_user_id)
  for update;
  if v_session.id is null then
    raise exception 'Call not found' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.profiles
    where id = v_uid and (is_blocked or account_status <> 'active')
  ) then
    raise exception 'This account is suspended or blocked' using errcode = '42501';
  end if;

  perform public.mark_call_presence(
    v_session.id, case when v_session.owner_user_id = v_uid then 'owner' else 'vet' end);
end;
$$;

revoke all on function public.touch_call(uuid) from public, anon;
grant execute on function public.touch_call(uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- As before, and now also whether the other person is waiting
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
  v_waiting boolean;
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

  -- Someone else is in the room now, so a person who missed the notice still sees it
  select coalesce(bool_or(
    case when v_role = 'owner' then s.vet_seen_at else s.owner_seen_at end > now() - interval '90 seconds'
  ), false) into v_waiting
  from public.call_sessions s
  where (s.consultation_id = p_consultation_id or s.booking_id = p_booking_id)
    and s.status in ('pending', 'active');

  return jsonb_build_object(
    'role', v_role,
    'otherWaiting', v_waiting,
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
-- As before, but the other person is told whenever they are not in the room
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
  v_other_here boolean;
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

  update public.call_sessions
  set owner_joined_at = case when v_role = 'owner' then coalesce(owner_joined_at, now()) else owner_joined_at end,
      vet_joined_at = case when v_role = 'vet' then coalesce(vet_joined_at, now()) else vet_joined_at end,
      -- Clinic staff may take the call in place of the vet
      vet_user_id = case when v_role = 'vet' then v_uid else vet_user_id end,
      updated_at = now()
  where id = v_session.id;
  v_session := public.mark_call_presence(v_session.id, v_role);

  v_other_here := coalesce(
    case when v_role = 'owner' then v_session.vet_seen_at else v_session.owner_seen_at end
      > now() - interval '90 seconds', false);
  -- Also when someone comes back, but pressing Join again and again sends one notice a minute
  if not v_other_here
     and (v_session.waiting_notice_at is null or v_session.waiting_notice_at <= now() - interval '1 minute') then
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
      update public.call_sessions set waiting_notice_at = now() where id = v_session.id;
    end if;
  end if;

  return v_info || jsonb_build_object('sessionId', v_session.id);
end;
$$;

-- ------------------------------------------------------------
-- As before, and leaving also counts while the call has not started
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
  v_started timestamptz;
begin
  select * into v_session from public.call_sessions
  where id = p_call_session_id and v_uid in (owner_user_id, vet_user_id)
  for update;
  if v_session.id is null then
    raise exception 'Call not found' using errcode = '42501';
  end if;
  if p_finish and v_session.vet_user_id is distinct from v_uid then
    raise exception 'Only the vet can finish the consultation' using errcode = '42501';
  end if;
  if v_session.status not in ('pending', 'active') then
    return;
  end if;

  -- The room is empty on this side from now on, also when the other person never came
  update public.call_sessions
  set owner_seen_at = case when owner_user_id = v_uid then null else owner_seen_at end,
      vet_seen_at = case when vet_user_id = v_uid then null else vet_seen_at end,
      updated_at = now()
  where id = v_session.id;
  -- Nobody talked yet. A vet who finishes after both were in the room did hold the call.
  if v_session.status = 'pending'
     and not (p_finish and num_nonnulls(v_session.owner_joined_at, v_session.vet_joined_at) = 2) then
    return;
  end if;
  v_started := coalesce(v_session.started_at, greatest(v_session.owner_joined_at, v_session.vet_joined_at));

  update public.call_sessions
  set started_at = v_started,
      ended_at = now(),
      duration_seconds = extract(epoch from now() - v_started)::integer,
      status = case when p_finish then 'ended' else status end,
      updated_at = now()
  where id = v_session.id;

  if p_finish then
    update public.online_consultations set status = 'completed', updated_at = now()
    where id = v_session.consultation_id and status in ('confirmed', 'in_call');
  end if;
end;
$$;

revoke all on function public.get_call_info(uuid, uuid) from public, anon;
revoke all on function public.join_call(uuid, uuid) from public, anon;
revoke all on function public.leave_call(uuid, boolean) from public, anon;
grant execute on function public.get_call_info(uuid, uuid) to authenticated, service_role;
grant execute on function public.join_call(uuid, uuid) to authenticated, service_role;
grant execute on function public.leave_call(uuid, boolean) to authenticated, service_role;
