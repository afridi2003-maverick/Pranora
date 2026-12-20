-- Forward-fix migration for BUG-11
-- Sync public.orders.payment_status when verifying or failing shop order payments.

create or replace function public.verify_and_complete_payment(
  p_gateway_tran_id text,
  p_val_id text,
  p_raw_response jsonb default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment record;
begin
  if auth.role() is distinct from 'service_role' and not public.is_admin() then
    raise exception 'Unauthorized: payment verification must be performed server-side';
  end if;

  if p_val_id is null or btrim(p_val_id) = '' then
    raise exception 'Validation ID (val_id) is required';
  end if;

  select * into v_payment
  from public.payments
  where gateway_tran_id = p_gateway_tran_id
  for update;

  if not found then
    raise exception 'Payment transaction not found for tran_id: %', p_gateway_tran_id;
  end if;

  if v_payment.status = 'paid' then
    return jsonb_build_object(
      'success', true,
      'paymentId', v_payment.id,
      'status', 'paid',
      'message', 'Payment was already verified and marked as paid'
    );
  end if;

  if v_payment.status = 'refunded' then
    raise exception 'Cannot verify a refunded payment';
  end if;

  update public.payments
  set status = 'paid',
      gateway_val_id = p_val_id,
      bank_tran_id = p_raw_response->>'bank_tran_id',
      card_type = p_raw_response->>'card_type',
      card_brand = p_raw_response->>'card_brand',
      raw_response = coalesce(p_raw_response, raw_response),
      updated_at = now()
  where id = v_payment.id;

  if v_payment.booking_id is not null then
    update public.bookings
    set payment_status = 'paid',
        payment_method = v_payment.method,
        status = case when status = 'pending' then 'confirmed' else status end,
        updated_at = now()
    where id = v_payment.booking_id;
  end if;

  if v_payment.order_id is not null then
    update public.orders
    set payment_status = 'paid',
        payment_method = v_payment.method,
        status = case when status = 'placed' then 'confirmed' else status end,
        updated_at = now()
    where id = v_payment.order_id;
  end if;

  return jsonb_build_object(
    'success', true,
    'paymentId', v_payment.id,
    'bookingId', v_payment.booking_id,
    'orderId', v_payment.order_id,
    'transactionId', p_gateway_tran_id,
    'status', 'paid',
    'amount', v_payment.amount
  );
end;
$$;

create or replace function public.cancel_or_fail_payment(
  p_gateway_tran_id text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment record;
begin
  if auth.role() is distinct from 'service_role' and not public.is_admin() then
    raise exception 'Unauthorized: payment failure updates must be performed server-side';
  end if;

  select * into v_payment
  from public.payments
  where gateway_tran_id = p_gateway_tran_id
  for update;

  if not found then
    raise exception 'Payment transaction not found for tran_id: %', p_gateway_tran_id;
  end if;

  if v_payment.status in ('paid', 'refunded') then
    raise exception 'Cannot mark a % payment as failed', v_payment.status;
  end if;

  update public.payments
  set status = 'failed',
      raw_response = jsonb_build_object('failure_reason', coalesce(p_reason, 'User cancelled or gateway failed')),
      updated_at = now()
  where id = v_payment.id;

  if v_payment.booking_id is not null then
    update public.bookings
    set payment_status = 'failed',
        updated_at = now()
    where id = v_payment.booking_id;
  end if;

  if v_payment.order_id is not null then
    update public.orders
    set payment_status = 'failed',
        updated_at = now()
    where id = v_payment.order_id;
  end if;

  return jsonb_build_object(
    'success', true,
    'paymentId', v_payment.id,
    'orderId', v_payment.order_id,
    'status', 'failed',
    'reason', p_reason
  );
end;
$$;
