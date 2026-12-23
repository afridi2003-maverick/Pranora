-- ============================================================================
-- Security fix: provider/vet could access ANY booking (AUDIT FIND-07)
-- ----------------------------------------------------------------------------
-- The bookings RLS policies and the lifecycle RPCs authorised any user holding
-- the 'provider' or 'vet' role for EVERY booking, so an unrelated provider could
-- read and modify other clinics' bookings. Scope access to the provider that
-- owns the booking's location, or the assigned vet. Forward-only.
-- ============================================================================

create or replace function public.is_provider_for_booking(p_location_id uuid, p_vet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select coalesce(
    (p_vet_id is not null and p_vet_id = auth.uid())
    or exists (
      select 1 from public.provider_locations pl
      join public.providers pr on pr.id = pl.provider_id
      where pl.id = p_location_id and pr.owner_user_id = auth.uid()
    ), false);
$fn$;

revoke all on function public.is_provider_for_booking(uuid, uuid) from public;
grant execute on function public.is_provider_for_booking(uuid, uuid) to authenticated, service_role;

drop policy if exists "bookings: select own, provider, or admin" on public.bookings;
create policy "bookings: select own, provider, or admin"
  on public.bookings for select
  using (auth.uid() = owner_id or is_admin() or public.is_provider_for_booking(location_id, vet_id));

drop policy if exists "bookings: update own, provider, or admin" on public.bookings;
create policy "bookings: update own, provider, or admin"
  on public.bookings for update
  using (auth.uid() = owner_id or is_admin() or public.is_provider_for_booking(location_id, vet_id))
  with check (auth.uid() = owner_id or is_admin() or public.is_provider_for_booking(location_id, vet_id));

-- --- cancel_booking: scope provider/vet, drop NULL-prone vet term (FIND-07) ---
CREATE OR REPLACE FUNCTION public.cancel_booking(p_booking_id uuid, p_reason text)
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

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  -- Verify permissions (owner, assigned vet, provider, or admin)
  -- FIND-01: reject anonymous callers explicitly; a NULL auth.uid() made the
  -- predicate below evaluate to NULL, which `if not (...)` treats as false.
  if auth.uid() is null and not public.is_superuser_session() then
    raise exception 'Authentication required';
  end if;

  if not (
    auth.uid() = v_booking.owner_id or
    public.is_admin() or
    public.is_provider_for_booking(v_booking.location_id, v_booking.vet_id) or
    public.is_superuser_session()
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

-- --- reschedule_booking: scope provider/vet, drop NULL-prone vet term (FIND-07) ---
CREATE OR REPLACE FUNCTION public.reschedule_booking(p_booking_id uuid, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_serial_no smallint DEFAULT NULL::smallint, p_reason text DEFAULT NULL::text)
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

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  -- Verify permissions
  -- FIND-01: reject anonymous callers explicitly; a NULL auth.uid() made the
  -- predicate below evaluate to NULL, which `if not (...)` treats as false.
  if auth.uid() is null and not public.is_superuser_session() then
    raise exception 'Authentication required';
  end if;

  if not (
    auth.uid() = v_booking.owner_id or
    public.is_admin() or
    public.is_provider_for_booking(v_booking.location_id, v_booking.vet_id) or
    public.is_superuser_session()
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

-- --- update_booking_status: scope provider/vet, drop NULL-prone vet term (FIND-07) ---
CREATE OR REPLACE FUNCTION public.update_booking_status(p_booking_id uuid, p_status booking_status, p_reason text DEFAULT NULL::text)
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

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  v_curr_status := v_booking.status;

  -- FIND-01: reject anonymous callers before the NULL-prone permission checks.
  if auth.uid() is null and not public.is_superuser_session() then
    raise exception 'Authentication required';
  end if;

  -- 1. Check permissions:
  -- Provider / Vet / Admin can change to confirmed, in_progress, completed, no_show, cancelled_by_provider.
  -- Owner can only cancel (via cancelled_by_owner).
  if p_status = 'cancelled_by_owner' then
    if not (
      auth.uid() = v_booking.owner_id or
      public.is_admin() or
      public.is_superuser_session()
    ) then
      raise exception 'Only the booking owner or admin can mark cancelled_by_owner';
    end if;
  else
    if not (
      public.is_admin() or
      public.is_provider_for_booking(v_booking.location_id, v_booking.vet_id) or
      public.is_superuser_session()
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

-- --- record_cash_payment: scope provider/vet, drop NULL-prone vet term (FIND-07) ---
CREATE OR REPLACE FUNCTION public.record_cash_payment(p_booking_id uuid, p_amount numeric DEFAULT NULL::numeric)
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

  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;

  -- FIND-01: reject anonymous callers before the NULL-prone permission check.
  if auth.uid() is null and not public.is_superuser_session() then
    raise exception 'Authentication required';
  end if;

  -- Verify permissions: Provider, Vet, Admin, or superuser/test session
  if not (
    public.is_admin() or
    public.is_provider_for_booking(v_booking.location_id, v_booking.vet_id) or
    public.is_superuser_session()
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

  -- FIND-05: do NOT set the price from the client. It is fixed at booking time.
  -- A supplied amount may only confirm the existing price.
  if p_amount is not null and p_amount <> coalesce(v_booking.price, p_amount) then
    raise exception 'Payment amount % does not match the booking price %',
      p_amount, v_booking.price;
  end if;

  update public.bookings
  set payment_status = 'paid',
      payment_method = 'cash',
      updated_at = now()
  where id = p_booking_id;

  return jsonb_build_object(
    'success', true,
    'bookingId', p_booking_id,
    'paymentStatus', 'paid',
    'paymentMethod', 'cash',
    'amount', v_booking.price,
    'message', 'Cash payment recorded successfully'
  );
end;
$function$;

