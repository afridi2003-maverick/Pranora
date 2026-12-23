-- ============================================================
-- Booking RPCs: only the people involved in a booking may change it
--
-- These functions are SECURITY DEFINER, so current_user inside them is always
-- the function owner (postgres). The old "current_user in ('postgres', ...)"
-- check was therefore true for every caller, including signed-out visitors.
-- Holding the provider or vet role was also enough to act on any clinic.
-- ============================================================

create or replace function public.can_manage_location(p_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    auth.role() = 'service_role'
    or public.is_admin()
    or exists (
      select 1
      from public.provider_locations pl
      join public.providers p on p.id = pl.provider_id
      where pl.id = p_location_id
        and p.owner_user_id = auth.uid()
    )
    or exists (
      select 1
      from public.location_vets lv
      join public.vets v on v.id = lv.vet_id
      where lv.location_id = p_location_id
        and v.user_id = auth.uid()
    ),
    false
  );
$$;

create or replace function public.can_manage_booking(p_location_id uuid, p_vet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_manage_location(p_location_id)
    or exists (
      select 1 from public.vets v
      where v.id = p_vet_id
        and v.user_id = auth.uid()
    );
$$;

revoke all on function public.can_manage_location(uuid) from public;
revoke all on function public.can_manage_booking(uuid, uuid) from public;
grant execute on function public.can_manage_location(uuid) to anon, authenticated, service_role;
grant execute on function public.can_manage_booking(uuid, uuid) to anon, authenticated, service_role;

create or replace function public.create_booking(p_location_id uuid, p_provider_service_id uuid, p_type booking_type, p_pet_id uuid DEFAULT NULL::uuid, p_vet_id uuid DEFAULT NULL::uuid, p_starts_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_serial_no smallint DEFAULT NULL::smallint, p_address_id uuid DEFAULT NULL::uuid, p_problem_note text DEFAULT NULL::text, p_attachments text[] DEFAULT '{}'::text[], p_payment_method payment_method DEFAULT 'cash'::payment_method)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_caller_id uuid;
  v_booking_id uuid;
  v_code text;
  v_service_price numeric(10,2);
  v_duration_min smallint;
  v_rule record;
  v_weekday smallint;
  v_date date;
  v_current_booked int;
  v_assigned_serial smallint;
  v_ends_at timestamptz;
  v_starts_at timestamptz;
begin
  -- 1. Caller authentication
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required to create booking';
  end if;

  -- 2. Verify and fetch provider service details
  select price, duration_min
  into v_service_price, v_duration_min
  from public.provider_services
  where id = p_provider_service_id and location_id = p_location_id;

  if v_service_price is null and not exists (select 1 from public.provider_services where id = p_provider_service_id) then
    raise exception 'Selected service is not offered at this location';
  end if;

  v_starts_at := p_starts_at;
  v_ends_at := p_ends_at;

  -- 3. Slot or Serial validation
  if p_type = 'slot' then
    if v_starts_at is null then
      raise exception 'Appointment start time is required for slot bookings';
    end if;

    v_date := (v_starts_at at time zone 'Asia/Dhaka')::date;
    v_weekday := extract(dow from (v_starts_at at time zone 'Asia/Dhaka'))::smallint;

    -- Check holiday or closure exception
    if exists (
      select 1 from public.availability_exceptions
      where location_id = p_location_id
        and date = v_date
        and (
          (p_vet_id is null and vet_id is null) or
          (p_vet_id is not null and (vet_id is null or vet_id = p_vet_id))
        )
        and is_closed = true
    ) then
      raise exception 'Provider is closed on the selected date';
    end if;

    -- Lock the rule row for concurrent slot booking serialization
    select * into v_rule
    from public.availability_rules
    where location_id = p_location_id
      and weekday = v_weekday
      and (
        (p_vet_id is not null and vet_id = p_vet_id) or
        (p_vet_id is not null and vet_id is null) or
        (p_vet_id is null)
      )
    order by (case when p_vet_id is not null and vet_id = p_vet_id then 1 else 2 end)
    limit 1
    for update;

    -- Check remaining capacity
    select count(*) into v_current_booked
    from public.bookings
    where location_id = p_location_id
      and (
        (p_vet_id is not null and vet_id = p_vet_id) or
        (p_vet_id is null and (v_rule.vet_id is null or vet_id = v_rule.vet_id))
      )
      and starts_at = v_starts_at
      and status in ('pending', 'confirmed');

    if v_current_booked >= coalesce(v_rule.capacity, 1) then
      raise exception 'Selected slot is no longer available';
    end if;

    if v_ends_at is null then
      v_ends_at := v_starts_at + (coalesce(v_duration_min, v_rule.slot_minutes, 20) || ' minutes')::interval;
    end if;

  elsif p_type = 'serial' then
    if v_starts_at is null then
      raise exception 'Session start time is required for serial bookings';
    end if;

    v_date := (v_starts_at at time zone 'Asia/Dhaka')::date;
    v_weekday := extract(dow from (v_starts_at at time zone 'Asia/Dhaka'))::smallint;

    -- Lock the rule row for concurrent serial assignment serialization
    select * into v_rule
    from public.availability_rules
    where location_id = p_location_id
      and weekday = v_weekday
      and (
        (p_vet_id is not null and vet_id = p_vet_id) or
        (p_vet_id is not null and vet_id is null) or
        (p_vet_id is null)
      )
    order by (case when p_vet_id is not null and vet_id = p_vet_id then 1 else 2 end)
    limit 1
    for update;

    if p_serial_no is null then
      -- Auto-assign next serial number
      select coalesce(max(serial_no), 0) + 1 into v_assigned_serial
      from public.bookings
      where location_id = p_location_id
        and (
          (p_vet_id is not null and vet_id = p_vet_id) or
          (p_vet_id is null and (v_rule.vet_id is null or vet_id = v_rule.vet_id))
        )
        and starts_at = v_starts_at
        and serial_no is not null
        and status in ('pending', 'confirmed');

      if v_rule.max_serials is not null and v_assigned_serial > v_rule.max_serials then
        raise exception 'All serials for this session are booked';
      end if;

      p_serial_no := v_assigned_serial;
    else
      -- Verify requested serial number is valid and not taken
      if v_rule.max_serials is not null and p_serial_no > v_rule.max_serials then
        raise exception 'Serial number exceeds maximum session serials';
      end if;

      if exists (
        select 1 from public.bookings
        where location_id = p_location_id
          and (
            (p_vet_id is not null and vet_id = p_vet_id) or
            (p_vet_id is null and (v_rule.vet_id is null or vet_id = v_rule.vet_id))
          )
          and starts_at = v_starts_at
          and serial_no = p_serial_no
          and status in ('pending', 'confirmed')
      ) then
        raise exception 'Serial number % is already booked', p_serial_no;
      end if;
    end if;

    if v_ends_at is null and v_rule.end_time is not null then
      v_ends_at := (v_date + v_rule.end_time) at time zone 'Asia/Dhaka';
    end if;

  else
    -- home_visit or online consultation
    if v_ends_at is null and v_starts_at is not null then
      v_ends_at := v_starts_at + (coalesce(v_duration_min, 30) || ' minutes')::interval;
    end if;
  end if;

  -- 4. Generate unique PRN- booking code
  loop
    v_code := 'PRN-' || upper(substr(md5(random()::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.bookings where code = v_code);
  end loop;

  -- 5. Insert booking row
  insert into public.bookings (
    code,
    owner_id,
    pet_id,
    location_id,
    vet_id,
    provider_service_id,
    type,
    status,
    starts_at,
    ends_at,
    serial_no,
    address_id,
    problem_note,
    attachments,
    price,
    payment_method,
    payment_status
  ) values (
    v_code,
    v_caller_id,
    p_pet_id,
    p_location_id,
    p_vet_id,
    p_provider_service_id,
    p_type,
    'pending',
    v_starts_at,
    v_ends_at,
    p_serial_no,
    p_address_id,
    p_problem_note,
    coalesce(p_attachments, '{}'),
    v_service_price,
    coalesce(p_payment_method, 'cash'),
    'pending'
  )
  returning id into v_booking_id;

  return jsonb_build_object(
    'bookingId', v_booking_id,
    'code', v_code,
    'status', 'pending',
    'serialNo', p_serial_no,
    'startsAt', to_char(v_starts_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
  );
end;
$function$;

create or replace function public.cancel_booking(p_booking_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_booking record;
  v_cutoff smallint;
  v_new_status booking_status;
begin
  select b.*, coalesce(pl.cancel_cutoff_hours, 2) as cutoff_hours
  into v_booking
  from public.bookings b
  left join public.provider_locations pl on pl.id = b.location_id
  where b.id = p_booking_id;

  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'Authentication required';
  end if;

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  -- Verify permissions (owner, assigned vet, provider, or admin)
  if not (
    auth.uid() = v_booking.owner_id or
    public.is_admin() or
    public.can_manage_booking(v_booking.location_id, v_booking.vet_id)
  ) then
    raise exception 'Not authorized to cancel this booking';
  end if;

  -- Validate cancellation cut-off for owner cancellations
  if auth.uid() = v_booking.owner_id and not public.is_admin() then
    v_cutoff := v_booking.cutoff_hours;
    if v_booking.starts_at is not null and now() > (v_booking.starts_at - (v_cutoff || ' hours')::interval) then
      raise exception 'Cancellation cut-off time has passed (% hours prior to appointment)', v_cutoff;
    end if;
    v_new_status := 'cancelled_by_owner';
  else
    v_new_status := 'cancelled_by_provider';
  end if;

  update public.bookings
  set status = v_new_status,
      cancel_reason = p_reason,
      updated_at = now()
  where id = p_booking_id;

  return jsonb_build_object(
    'success', true,
    'message', 'Booking cancelled successfully'
  );
end;
$function$;

create or replace function public.reschedule_booking(p_booking_id uuid, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_serial_no smallint DEFAULT NULL::smallint, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_booking record;
  v_cutoff smallint;
  v_ends_at timestamptz;
  v_slot_count int;
begin
  select b.*, coalesce(pl.cancel_cutoff_hours, 2) as cutoff_hours
  into v_booking
  from public.bookings b
  left join public.provider_locations pl on pl.id = b.location_id
  where b.id = p_booking_id;

  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'Authentication required';
  end if;

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  -- Verify permissions
  if not (
    auth.uid() = v_booking.owner_id or
    public.is_admin() or
    public.can_manage_booking(v_booking.location_id, v_booking.vet_id)
  ) then
    raise exception 'Not authorized to reschedule this booking';
  end if;

  -- Check cancellation cutoff on original time
  if auth.uid() = v_booking.owner_id and not public.is_admin() then
    v_cutoff := v_booking.cutoff_hours;
    if v_booking.starts_at is not null and now() > (v_booking.starts_at - (v_cutoff || ' hours')::interval) then
      raise exception 'Reschedule cut-off time has passed (% hours prior to appointment)', v_cutoff;
    end if;
  end if;

  v_ends_at := coalesce(p_ends_at, p_starts_at + interval '20 minutes');

  -- Verify new slot availability
  if v_booking.type = 'slot' then
    select count(*) into v_slot_count
    from public.bookings
    where location_id = v_booking.location_id
      and (v_booking.vet_id is null or vet_id = v_booking.vet_id)
      and starts_at = p_starts_at
      and id <> p_booking_id
      and status in ('pending', 'confirmed');

    if v_slot_count >= 1 then
      raise exception 'Selected slot is no longer available';
    end if;
  end if;

  update public.bookings
  set starts_at = p_starts_at,
      ends_at = v_ends_at,
      serial_no = p_serial_no,
      status = 'pending',
      cancel_reason = case when p_reason is not null then 'Rescheduled: ' || p_reason else cancel_reason end,
      updated_at = now()
  where id = p_booking_id;

  return jsonb_build_object(
    'success', true,
    'message', 'Booking rescheduled successfully'
  );
end;
$function$;

create or replace function public.update_booking_status(p_booking_id uuid, p_status booking_status, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_booking record;
  v_curr_status booking_status;
begin
  select b.*
  into v_booking
  from public.bookings b
  where b.id = p_booking_id;

  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'Authentication required';
  end if;

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  v_curr_status := v_booking.status;

  -- 1. Check permissions:
  -- Provider / Vet / Admin can change to confirmed, in_progress, completed, no_show, cancelled_by_provider.
  -- Owner can only cancel (via cancelled_by_owner).
  if p_status = 'cancelled_by_owner' then
    if not (
      auth.uid() = v_booking.owner_id or
      public.is_admin()
    ) then
      raise exception 'Only the booking owner or admin can mark cancelled_by_owner';
    end if;
  else
    if not (
      public.is_admin() or
        public.can_manage_booking(v_booking.location_id, v_booking.vet_id)
    ) then
      raise exception 'Not authorized to update booking status to %', p_status;
    end if;
  end if;

  -- 2. State machine validation:
  if v_curr_status = p_status then
    return jsonb_build_object(
      'success', true,
      'bookingId', p_booking_id,
      'status', p_status,
      'message', 'Status unchanged'
    );
  end if;

  -- Disallow transitions from terminal states
  if v_curr_status in ('completed', 'cancelled_by_owner', 'cancelled_by_provider', 'no_show', 'expired') then
    raise exception 'Cannot transition booking from terminal status % to %', v_curr_status, p_status;
  end if;

  -- Validate allowed transitions:
  case v_curr_status
    when 'pending' then
      if p_status not in ('confirmed', 'cancelled_by_provider', 'cancelled_by_owner', 'expired') then
        raise exception 'Invalid transition from pending to %', p_status;
      end if;
    when 'confirmed' then
      if p_status not in ('in_progress', 'completed', 'cancelled_by_provider', 'cancelled_by_owner', 'no_show') then
        raise exception 'Invalid transition from confirmed to %', p_status;
      end if;
    when 'in_progress' then
      if p_status not in ('completed', 'cancelled_by_provider') then
        raise exception 'Invalid transition from in_progress to %', p_status;
      end if;
    else
      raise exception 'Unhandled current status %', v_curr_status;
  end case;

  -- 3. Perform update
  update public.bookings
  set status = p_status,
      cancel_reason = case when p_reason is not null then p_reason else cancel_reason end,
      updated_at = now()
  where id = p_booking_id;

  return jsonb_build_object(
    'success', true,
    'bookingId', p_booking_id,
    'status', p_status,
    'previousStatus', v_curr_status,
    'message', 'Booking status updated successfully'
  );
end;
$function$;

create or replace function public.record_cash_payment(p_booking_id uuid, p_amount numeric DEFAULT NULL::numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_booking record;
begin
  select b.*
  into v_booking
  from public.bookings b
  where b.id = p_booking_id;

  if auth.uid() is null and auth.role() is distinct from 'service_role' then
    raise exception 'Authentication required';
  end if;

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  -- Verify permissions: the clinic that owns the booking, its vet, or admin
  if not (
    public.is_admin() or
    public.can_manage_booking(v_booking.location_id, v_booking.vet_id)
  ) then
    raise exception 'Not authorized to record payment for this booking';
  end if;

  if v_booking.payment_status = 'paid' then
    return jsonb_build_object(
      'success', true,
      'bookingId', p_booking_id,
      'paymentStatus', 'paid',
      'message', 'Booking is already marked as paid'
    );
  end if;

  -- Update payment status and price if specified
  update public.bookings
  set payment_status = 'paid',
      payment_method = 'cash',
      price = coalesce(p_amount, price),
      updated_at = now()
  where id = p_booking_id;

  return jsonb_build_object(
    'success', true,
    'bookingId', p_booking_id,
    'paymentStatus', 'paid',
    'paymentMethod', 'cash',
    'amount', coalesce(p_amount, v_booking.price),
    'message', 'Cash payment recorded successfully'
  );
end;
$function$;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in (
        'create_booking', 'cancel_booking', 'reschedule_booking',
        'update_booking_status', 'record_cash_payment'
      )
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;
