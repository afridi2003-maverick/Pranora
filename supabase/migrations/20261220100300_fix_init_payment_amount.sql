-- Forward-fix migration for BUG-03
-- Derive payable amount server-side from bookings.price / provider_services.price
-- instead of trusting client-supplied p_amount.

create or replace function public.init_online_payment(
  p_booking_id uuid,
  p_method public.payment_method,
  p_amount numeric,
  p_gateway text default 'sslcommerz'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid;
  v_booking record;
  v_expected_amount numeric(10,2);
  v_tran_id text;
  v_payment_id uuid;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required to initiate payment';
  end if;

  select b.*, ps.price as svc_price
  into v_booking
  from public.bookings b
  left join public.provider_services ps on ps.id = b.provider_service_id
  where b.id = p_booking_id
  for update of b;

  if not found then
    raise exception 'Booking not found';
  end if;

  if v_booking.owner_id <> v_caller_id and not public.is_admin() then
    raise exception 'Unauthorized: Booking does not belong to caller';
  end if;

  if v_booking.payment_status = 'paid' then
    raise exception 'Booking is already paid';
  end if;

  v_expected_amount := coalesce(v_booking.price, v_booking.svc_price);
  if v_expected_amount is null or v_expected_amount <= 0 then
    raise exception 'Invalid booking amount for payment';
  end if;

  if p_amount is not null and p_amount <> v_expected_amount then
    raise exception 'Amount mismatch: expected %, received %', v_expected_amount, p_amount;
  end if;

  v_tran_id := 'PRN-' || to_char(now(), 'YYMMDDHH24MISS') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  insert into public.payments (
    booking_id,
    user_id,
    amount,
    currency,
    method,
    status,
    gateway,
    gateway_tran_id
  ) values (
    p_booking_id,
    v_caller_id,
    v_expected_amount,
    'BDT',
    p_method,
    'pending',
    coalesce(p_gateway, 'sslcommerz'),
    v_tran_id
  )
  returning id into v_payment_id;

  update public.bookings
  set payment_method = p_method,
      updated_at = now()
  where id = p_booking_id;

  return jsonb_build_object(
    'success', true,
    'paymentId', v_payment_id,
    'transactionId', v_tran_id,
    'amount', v_expected_amount,
    'currency', 'BDT',
    'method', p_method,
    'gateway', coalesce(p_gateway, 'sslcommerz')
  );
end;
$$;
