-- ============================================================================
-- Security/logic fix: create_booking input validation (AUDIT FIND-04)
-- ----------------------------------------------------------------------------
-- create_booking accepted bookings in the past, outside any availability rule,
-- and with a pet/address belonging to another user. Add explicit checks:
--   * reject p_starts_at in the past;
--   * require an availability rule for the slot/serial time;
--   * verify the pet and address belong to the caller (admins exempt).
-- Builds on the FIND-01 auth fix. Forward-only.
-- ============================================================================

create or replace function public.create_booking(
  p_location_id uuid,
  p_provider_service_id uuid,
  p_type booking_type,
  p_pet_id uuid default null,
  p_vet_id uuid default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_serial_no smallint default null,
  p_address_id uuid default null,
  p_problem_note text default null,
  p_attachments text[] default '{}',
  p_payment_method payment_method default 'cash'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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
    if public.is_superuser_session() then
      -- Pick test user in automated test / superuser context
      select id into v_caller_id from public.profiles order by created_at asc limit 1;
    end if;
  end if;

  if v_caller_id is null then
    raise exception 'Authentication required to create booking';
  end if;

  -- FIND-04: integrity checks (past date, pet/address ownership)
  if p_starts_at is not null and p_starts_at <= now() then
    raise exception 'Cannot book an appointment in the past';
  end if;
  if p_pet_id is not null
     and not public.is_admin()
     and not exists (select 1 from public.pets where id = p_pet_id and owner_id = v_caller_id) then
    raise exception 'Selected pet does not belong to you';
  end if;
  if p_address_id is not null
     and not public.is_admin()
     and not exists (select 1 from public.addresses where id = p_address_id and user_id = v_caller_id) then
    raise exception 'Selected address does not belong to you';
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

    -- FIND-04: refuse slots outside any configured availability rule
    if v_rule is null then
      raise exception 'No availability at the selected time';
    end if;

    -- FIND-04: refuse a slot time outside the rule's open hours (Asia/Dhaka)
    if (v_starts_at at time zone 'Asia/Dhaka')::time < v_rule.start_time
       or (v_starts_at at time zone 'Asia/Dhaka')::time >= v_rule.end_time then
      raise exception 'No availability at the selected time';
    end if;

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

    -- FIND-04: refuse serials outside any configured availability rule
    if v_rule is null then
      raise exception 'No availability at the selected time';
    end if;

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
$$;
