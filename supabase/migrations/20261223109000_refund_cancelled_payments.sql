-- ============================================================
-- Paid bookings and orders that are cancelled get a refund request
--
-- Cancelling kept the customer's money with nothing for an admin to act on, and
-- a payment arriving after cancellation was accepted silently.
-- ============================================================

create or replace function public.request_refund_on_cancel()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status::text like 'cancelled%' and old.status::text not like 'cancelled%' then
    update public.payments
    set refund_status = 'requested',
        refund_amount = amount,
        refund_reason = 'Cancelled after payment',
        updated_at = now()
    where status = 'paid'
      and refund_status in ('none', 'rejected')
      and case when tg_table_name = 'orders' then order_id = new.id else booking_id = new.id end;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_refund_on_booking_cancel on public.bookings;
create trigger trg_refund_on_booking_cancel
  after update of status on public.bookings
  for each row execute function public.request_refund_on_cancel();

drop trigger if exists trg_refund_on_order_cancel on public.orders;
create trigger trg_refund_on_order_cancel
  after update of status on public.orders
  for each row execute function public.request_refund_on_cancel();

create or replace function public.verify_and_complete_payment(p_gateway_tran_id text, p_val_id text, p_raw_response jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  -- Money that arrives after a cancellation is owed back to the customer
  update public.payments p
  set refund_status = 'requested',
      refund_amount = p.amount,
      refund_reason = 'Payment received after cancellation',
      updated_at = now()
  where p.id = v_payment.id
    and (
      exists (select 1 from public.bookings b where b.id = p.booking_id and b.status::text like 'cancelled%')
      or exists (select 1 from public.orders o where o.id = p.order_id and o.status = 'cancelled')
    );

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
$function$;

create or replace function public.init_online_payment(p_booking_id uuid, p_method payment_method, p_amount numeric, p_gateway text DEFAULT 'sslcommerz'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  if v_booking.status not in ('pending', 'confirmed', 'in_progress', 'completed') then
    raise exception 'This booking is no longer active';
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
$function$;

create or replace function public.init_order_online_payment(p_order_id uuid, p_method payment_method DEFAULT 'card'::payment_method, p_gateway text DEFAULT 'sslcommerz'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_caller_id uuid;
  v_order record;
  v_tran_id text;
  v_payment_id uuid;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required to initiate payment';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;

  if v_order.owner_id <> v_caller_id and not public.is_admin() then
    raise exception 'Unauthorized to pay for this order';
  end if;

  if v_order.payment_status = 'paid' then
    raise exception 'Order is already paid';
  end if;

  if v_order.status in ('cancelled', 'returned') then
    raise exception 'This order is no longer active';
  end if;

  -- Unique transaction ID: PRN-ORD-<timestamp>-<random>
  v_tran_id := 'PRN-ORD-' || to_char(now(), 'YYMMDDHH24MISS') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  -- Update order payment method
  update public.orders
  set payment_method = p_method,
      updated_at = now()
  where id = p_order_id;

  -- Insert payment if payments table exists
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'payments') then
    insert into public.payments (
      order_id,
      user_id,
      amount,
      currency,
      method,
      status,
      gateway,
      gateway_tran_id
    ) values (
      p_order_id,
      v_caller_id,
      v_order.total,
      'BDT',
      p_method,
      'pending',
      coalesce(p_gateway, 'sslcommerz'),
      v_tran_id
    )
    returning id into v_payment_id;
  end if;

  return jsonb_build_object(
    'paymentId', v_payment_id,
    'orderId', p_order_id,
    'transactionId', v_tran_id,
    'amount', v_order.total,
    'currency', 'BDT',
    'method', p_method,
    'status', 'pending'
  );
end;
$function$;

create or replace function public.process_payment_refund(p_payment_id uuid, p_action text, p_admin_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_admin_id uuid;
  v_payment record;
  v_new_status text;
  v_ref_tran text;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Unauthorized: Only administrators can process refunds';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment not found: %', p_payment_id;
  end if;

  if v_payment.refund_status = 'processed' or v_payment.status = 'refunded' then
    raise exception 'Refund has already been processed for payment %', p_payment_id;
  end if;

  if p_action = 'approved' or p_action = 'processed' then
    if v_payment.status <> 'paid' then
      raise exception 'Only paid transactions can be refunded (current status: %)', v_payment.status;
    end if;

    v_new_status := 'processed';
    v_ref_tran := 'REF-' || to_char(now(), 'YYMMDD') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

    update public.payments
    set status = 'refunded',
        refund_status = 'processed',
        refund_admin_note = p_admin_note,
        refunded_at = now(),
        refund_tran_id = v_ref_tran,
        updated_at = now()
    where id = p_payment_id;

    if v_payment.booking_id is not null then
      update public.bookings
      set payment_status = 'refunded',
          status = case when status in ('pending', 'confirmed') then 'cancelled_by_provider' else status end,
          updated_at = now()
      where id = v_payment.booking_id;
    end if;

    if v_payment.order_id is not null then
      update public.orders
      set payment_status = 'refunded',
          updated_at = now()
      where id = v_payment.order_id;
    end if;

  elsif p_action = 'rejected' then
    v_new_status := 'rejected';

    update public.payments
    set refund_status = 'rejected',
        refund_admin_note = p_admin_note,
        updated_at = now()
    where id = p_payment_id;
  else
    raise exception 'Invalid refund action: %', p_action;
  end if;

  return jsonb_build_object(
    'success', true,
    'paymentId', p_payment_id,
    'refundStatus', v_new_status,
    'refundTranId', v_ref_tran,
    'action', p_action
  );
end;
$function$;
