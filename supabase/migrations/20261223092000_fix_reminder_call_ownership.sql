-- ============================================================================
-- Security fix: reminder/call ownership + guessable video room (AUDIT FIND-19)
-- ----------------------------------------------------------------------------
-- schedule_booking_reminders and initiate_call never checked that the booking
-- belonged to the caller, so any authenticated user could attach (and, via
-- ON CONFLICT, overwrite) reminders on someone else's booking and open a call
-- session on it. initiate_call also derived room_name from the first 8 chars of
-- the booking UUID (guessable). Add ownership checks, use a random room token,
-- and pin search_path (FIND-34). Forward-only.
-- ============================================================================

create or replace function public.schedule_booking_reminders(
  p_booking_id uuid,
  p_scheduled_at timestamptz,
  p_enable_24h boolean default true,
  p_enable_1h boolean default true,
  p_channel text default 'both'
)
returns setof booking_reminders
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_user_id uuid := auth.uid();
  v_owner uuid;
  v_24h timestamptz := p_scheduled_at - interval '24 hours';
  v_1h timestamptz := p_scheduled_at - interval '1 hour';
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- FIND-19: only the booking owner (or an admin) may schedule its reminders.
  select owner_id into v_owner from public.bookings where id = p_booking_id;
  if v_owner is null then
    raise exception 'Booking not found';
  end if;
  if v_owner is distinct from v_user_id and not public.is_admin() then
    raise exception 'Unauthorized: cannot schedule reminders for another user''s booking';
  end if;

  if p_enable_24h and v_24h > now() then
    insert into public.booking_reminders (booking_id, user_id, reminder_window, remind_at, status, channel)
    values (p_booking_id, v_owner, '24h', v_24h, 'pending', p_channel)
    on conflict (booking_id, reminder_window)
    do update set remind_at = excluded.remind_at, status = 'pending', channel = excluded.channel;
  end if;

  if p_enable_1h and v_1h > now() then
    insert into public.booking_reminders (booking_id, user_id, reminder_window, remind_at, status, channel)
    values (p_booking_id, v_owner, '1h', v_1h, 'pending', p_channel)
    on conflict (booking_id, reminder_window)
    do update set remind_at = excluded.remind_at, status = 'pending', channel = excluded.channel;
  end if;

  return query
    select * from public.booking_reminders
    where booking_id = p_booking_id
    order by remind_at asc;
end;
$function$;

create or replace function public.initiate_call(p_booking_id uuid, p_call_type text)
returns call_sessions
language plpgsql
security definer
set search_path = public
as $function$
declare
  v_user_id uuid := auth.uid();
  v_booking record;
  v_room_name text;
  v_session public.call_sessions;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_call_type not in ('audio', 'video') then
    raise exception 'Invalid call type: %', p_call_type;
  end if;

  -- FIND-19: only the booking owner, its provider/vet, or an admin may start a call.
  select owner_id, location_id, vet_id into v_booking
  from public.bookings where id = p_booking_id;
  if v_booking is null then
    raise exception 'Booking not found';
  end if;
  if v_booking.owner_id is distinct from v_user_id
     and not public.is_provider_for_booking(v_booking.location_id, v_booking.vet_id)
     and not public.is_admin() then
    raise exception 'Unauthorized: cannot start a call for this booking';
  end if;

  -- FIND-19: unguessable room name (was left(booking_id, 8)).
  v_room_name := 'pranora-' || p_call_type || '-' || replace(gen_random_uuid()::text, '-', '');

  insert into public.call_sessions (
    booking_id, call_type, status, room_name, initiated_by_user_id, started_at
  )
  values (
    p_booking_id, p_call_type, 'pending', v_room_name, v_user_id, now()
  )
  returning * into v_session;

  return v_session;
end;
$function$;
