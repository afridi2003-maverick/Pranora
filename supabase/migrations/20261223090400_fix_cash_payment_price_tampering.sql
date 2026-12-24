-- ============================================================================
-- Security fix: price tampering in record_cash_payment (AUDIT FIND-05)
-- ----------------------------------------------------------------------------
-- record_cash_payment wrote `price = coalesce(p_amount, price)`, taking the
-- amount straight from the caller. Combined with the (now fixed) auth bypass
-- this let a booking be marked paid at an arbitrary price (e.g. 1 BDT). Even
-- for an authorised provider, the price must not be rewritten at payment time.
--
-- Fix: never set the price from the client. The price is fixed at booking
-- creation; a supplied p_amount may only be used to confirm it and is rejected
-- if it does not match. Forward-only (builds on the FIND-01 auth fix).
-- ============================================================================

create or replace function public.record_cash_payment(
  p_booking_id uuid,
  p_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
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
    public.has_role('provider'::user_role) or
    public.has_role('vet'::user_role) or
    auth.uid() = v_booking.vet_id or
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
$$;

grant execute on function public.record_cash_payment(uuid, numeric) to authenticated;
