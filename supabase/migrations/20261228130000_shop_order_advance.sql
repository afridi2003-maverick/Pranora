-- An advance confirms a shop order, and a guest leaves an email address for the confirmation.
--
-- Inside Dhaka the advance is the delivery fee; elsewhere it is half of the total, rounded up to a
-- whole taka. It is paid through the gateway, and the rest in cash on delivery. A shop cannot
-- confirm an order before that. Orders placed before this migration have no advance.
-- Needs 20261228120000_guest_shop_orders.sql.

-- 1. Columns -----------------------------------------------------------------------
alter table public.orders
  add column if not exists advance_amount numeric(10,2) not null default 0 check (advance_amount >= 0),
  add column if not exists advance_paid_at timestamptz,
  add column if not exists guest_email text;

alter table public.payments
  add column if not exists purpose text not null default 'full' check (purpose in ('full', 'advance'));

-- A guest has no account. Only an advance can be paid without one.
alter table public.payments alter column user_id drop not null;
alter table public.payments drop constraint if exists payments_guest_pays_advance;
alter table public.payments add constraint payments_guest_pays_advance
  check (user_id is not null or purpose = 'advance');

-- 2. The rule ----------------------------------------------------------------------
-- The same sum is shown at checkout by orderAdvance() in packages/api/src/shop/advance.ts
create or replace function public.set_order_advance()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.advance_amount := case
    when new.delivery_fee <= 60 then new.delivery_fee
    else ceil(new.total / 2)
  end;
  new.advance_paid_at := null;
  return new;
end;
$$;

drop trigger if exists trg_set_order_advance on public.orders;
create trigger trg_set_order_advance
  before insert on public.orders
  for each row execute function public.set_order_advance();

-- Paying the whole price online also counts. Cash that a shop records itself does not.
create or replace function public.guard_order_advance()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status = 'placed' and new.status in ('confirmed', 'shipped', 'delivered')
     and new.advance_amount > 0 and new.advance_paid_at is null
     and not (new.payment_status = 'paid' and new.payment_method <> 'cash') then
    raise exception 'The advance has not been paid yet';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_order_advance on public.orders;
create trigger trg_guard_order_advance
  before update of status on public.orders
  for each row execute function public.guard_order_advance();

-- After an advance the rest is cash, so the full price cannot be charged as well
create or replace function public.guard_full_order_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.orders where id = new.order_id and advance_paid_at is not null) then
    raise exception 'The advance is paid. The rest is due in cash';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_full_order_payment on public.payments;
create trigger trg_guard_full_order_payment
  before insert on public.payments
  for each row when (new.order_id is not null and new.purpose = 'full')
  execute function public.guard_full_order_payment();

revoke execute on function public.set_order_advance() from public, anon, authenticated;
revoke execute on function public.guard_order_advance() from public, anon, authenticated;
revoke execute on function public.guard_full_order_payment() from public, anon, authenticated;

-- 3. Starting an advance payment ---------------------------------------------------
-- Internal. The two functions below check who is asking.
create or replace function public.start_order_advance(p_order_id uuid, p_user_id uuid, p_method payment_method)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
begin
  select * into v_order from public.orders where id = p_order_id for update;
  if v_order.status is distinct from 'placed' or v_order.payment_status = 'paid'
     or v_order.advance_paid_at is not null or v_order.advance_amount <= 0 then
    raise exception 'This order has no advance to pay';
  end if;
  if p_method = 'cash' then
    raise exception 'The advance is paid online';
  end if;

  -- The rest is paid on delivery, also when the buyer first tried to pay everything online
  update public.orders set payment_method = 'cash', updated_at = now()
  where id = v_order.id and payment_method <> 'cash';

  insert into public.payments (order_id, user_id, amount, method, status, gateway, gateway_tran_id, purpose)
  values (
    v_order.id, p_user_id, v_order.advance_amount, p_method, 'pending', 'sslcommerz',
    'PRN-ADV-' || to_char(now(), 'YYMMDDHH24MISS') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    'advance'
  )
  returning * into v_payment;

  return jsonb_build_object(
    'paymentId', v_payment.id,
    'orderId', v_order.id,
    'transactionId', v_payment.gateway_tran_id,
    'amount', v_payment.amount,
    'currency', v_payment.currency
  );
end;
$$;

create or replace function public.init_order_advance_payment(p_order_id uuid, p_method payment_method default 'card')
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required to initiate payment';
  end if;
  if not exists (select 1 from public.orders where id = p_order_id and owner_id = auth.uid()) then
    raise exception 'Unauthorized to pay for this order';
  end if;
  return public.start_order_advance(p_order_id, auth.uid(), p_method);
end;
$$;

-- For the web server. The reference was made on the guest's device and is known only there.
create or replace function public.init_guest_order_advance_payment(
  p_order_id uuid,
  p_client_ref uuid,
  p_method payment_method default 'card'
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.orders where id = p_order_id and owner_id is null and client_ref = p_client_ref
  ) then
    raise exception 'Unauthorized to pay for this order';
  end if;
  return public.start_order_advance(p_order_id, null, p_method);
end;
$$;

revoke all on function public.start_order_advance(uuid, uuid, payment_method)
  from public, anon, authenticated, service_role;
revoke all on function public.init_order_advance_payment(uuid, payment_method) from public, anon;
grant execute on function public.init_order_advance_payment(uuid, payment_method) to authenticated;
revoke all on function public.init_guest_order_advance_payment(uuid, uuid, payment_method)
  from public, anon, authenticated;
grant execute on function public.init_guest_order_advance_payment(uuid, uuid, payment_method) to service_role;

-- 4. A guest order keeps an email address, where the confirmation goes ----------------
create or replace function public.create_guest_order_with_email(
  p_email text,
  p_provider_id uuid,
  p_shipping_address text,
  p_phone text,
  p_items jsonb,
  p_delivery_fee numeric,
  p_client_ref uuid,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if nullif(btrim(coalesce(p_email, '')), '') is null then
    raise exception 'An email address is required';
  end if;
  v_result := public.create_guest_shop_order(
    p_provider_id, p_shipping_address, p_phone, p_items, p_delivery_fee, p_client_ref, p_notes
  );
  update public.orders set guest_email = lower(btrim(p_email))
  where id = (v_result->>'order_id')::uuid and guest_email is null;
  return v_result;
end;
$$;

revoke all on function public.create_guest_order_with_email(text, uuid, text, text, jsonb, numeric, uuid, text)
  from public, anon, authenticated;
grant execute on function public.create_guest_order_with_email(text, uuid, text, text, jsonb, numeric, uuid, text)
  to service_role;
-- Only through the function above, so every guest order has an email address
revoke execute on function public.create_guest_shop_order(uuid, text, text, jsonb, numeric, uuid, text)
  from service_role;

-- 5. When the gateway confirms -----------------------------------------------------
-- As in 20261223126000_confirmed_payments_and_earnings.sql, with the advance added
create or replace function public.verify_and_complete_payment(
  p_gateway_tran_id text,
  p_val_id text,
  p_raw_response jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Unauthorized: payment verification must be performed server-side';
  end if;
  if nullif(btrim(coalesce(p_val_id, '')), '') is null then
    raise exception 'Validation ID (val_id) is required';
  end if;

  select * into v_payment from public.payments
  where gateway_tran_id = p_gateway_tran_id
  for update;
  if not found then
    raise exception 'Payment transaction not found for tran_id: %', p_gateway_tran_id;
  end if;

  if v_payment.status = 'paid' then
    return jsonb_build_object('success', true, 'paymentId', v_payment.id, 'status', 'paid');
  end if;
  if v_payment.status = 'refunded' then
    raise exception 'Cannot verify a refunded payment';
  end if;

  if (p_raw_response->>'amount')::numeric is distinct from v_payment.amount
     or p_raw_response->>'currency' is distinct from v_payment.currency then
    raise exception 'Payment does not match: expected % %, gateway confirmed % %',
      v_payment.amount, v_payment.currency, p_raw_response->>'amount', p_raw_response->>'currency';
  end if;

  update public.payments
  set status = 'paid',
      gateway_val_id = p_val_id,
      bank_tran_id = p_raw_response->>'bank_tran_id',
      card_type = p_raw_response->>'card_type',
      card_brand = p_raw_response->>'card_brand',
      raw_response = p_raw_response,
      updated_at = now()
  where id = v_payment.id;

  update public.bookings
  set payment_status = 'paid',
      payment_method = v_payment.method,
      status = case when status = 'pending' then 'confirmed' else status end,
      updated_at = now()
  where id = v_payment.booking_id and payment_status <> 'paid';
  if not found and v_payment.booking_id is not null then
    -- Someone paid twice for the same visit
    update public.payments
    set refund_status = 'requested', refund_amount = amount, refund_reason = 'Paid more than once'
    where id = v_payment.id;
  end if;

  if v_payment.purpose = 'advance' then
    -- Part of the price. The rest is cash, so the order itself is not paid yet.
    update public.orders
    set advance_paid_at = now(),
        status = case when status = 'placed' then 'confirmed' else status end,
        updated_at = now()
    where id = v_payment.order_id and advance_paid_at is null and payment_status <> 'paid'
      and status <> 'cancelled'
    returning * into v_order;
  else
    update public.orders
    set payment_status = 'paid',
        payment_method = v_payment.method,
        status = case when status = 'placed' then 'confirmed' else status end,
        updated_at = now()
    where id = v_payment.order_id and payment_status <> 'paid' and advance_paid_at is null;
  end if;
  if not found and v_payment.order_id is not null then
    update public.payments
    set refund_status = 'requested', refund_amount = amount, refund_reason = 'Paid more than once'
    where id = v_payment.id;
  end if;

  if v_order.id is not null then
    insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
    select x.user_id,
      'অর্ডার নিশ্চিত হয়েছে (' || v_order.code || ')',
      'Order confirmed (' || v_order.code || ')',
      'অগ্রিম ৳' || v_payment.amount::text || ' পাওয়া গেছে। বাকি ৳' || (v_order.total - v_payment.amount)::text || ' ডেলিভারির সময় নগদ।',
      'The advance of BDT ' || v_payment.amount::text || ' is received. BDT ' || (v_order.total - v_payment.amount)::text || ' is due in cash on delivery.',
      jsonb_build_object('order_id', v_order.id, 'order_code', v_order.code), 'in_app'
    from (
      select v_order.owner_id as user_id
      union
      select owner_user_id from public.providers where id = v_order.provider_id
    ) x
    where x.user_id is not null;
  end if;

  -- Money that arrives after a cancellation is owed back to the customer
  update public.payments p
  set refund_status = 'requested',
      refund_amount = p.amount,
      refund_reason = 'Payment received after cancellation',
      updated_at = now()
  where p.id = v_payment.id
    and (
      exists (select 1 from public.bookings b where b.id = p.booking_id
              and b.status::text in ('cancelled_by_owner', 'cancelled_by_provider', 'expired'))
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
$$;

revoke execute on function public.verify_and_complete_payment(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.verify_and_complete_payment(text, text, jsonb) to service_role;

-- "user_id <> caller" is null for a guest's payment, which would let anyone signed in through
create or replace function public.request_payment_refund(
  p_payment_id uuid,
  p_reason text,
  p_amount numeric default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid;
  v_payment record;
  v_refund_amt numeric;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required to request a refund';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id;

  if not found then
    raise exception 'Payment not found: %', p_payment_id;
  end if;

  if v_payment.user_id is distinct from v_caller_id and not public.is_admin() then
    raise exception 'Unauthorized: Payment does not belong to caller';
  end if;

  if v_payment.status <> 'paid' then
    raise exception 'Only paid transactions can be refunded (current status: %)', v_payment.status;
  end if;

  if v_payment.refund_status in ('requested', 'approved', 'processed') then
    raise exception 'A refund has already been requested or processed for this payment';
  end if;

  v_refund_amt := coalesce(p_amount, v_payment.amount);
  if v_refund_amt > v_payment.amount or v_refund_amt <= 0 then
    raise exception 'Invalid refund amount: % (original: %)', v_refund_amt, v_payment.amount;
  end if;

  update public.payments
  set refund_status = 'requested',
      refund_amount = v_refund_amt,
      refund_reason = p_reason,
      updated_at = now()
  where id = p_payment_id;

  return jsonb_build_object(
    'success', true,
    'paymentId', p_payment_id,
    'refundStatus', 'requested',
    'refundAmount', v_refund_amt,
    'message', 'Refund request submitted for administrator review'
  );
end;
$$;

-- 6. Orders whose advance never comes ----------------------------------------------
-- They hold stock, so they are cancelled after an hour. A payment that still arrives is refunded
-- by verify_and_complete_payment.
create or replace function public.cancel_unpaid_shop_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order record;
  v_count integer := 0;
begin
  for v_order in
    select id, owner_id, code from public.orders
    where status = 'placed' and advance_amount > 0 and advance_paid_at is null
      and payment_status <> 'paid' and created_at < now() - interval '1 hour'
    for update skip locked
  loop
    update public.products p set stock = p.stock + i.quantity
    from public.order_items i
    where i.order_id = v_order.id and p.id = i.product_id;

    update public.orders
    set status = 'cancelled',
        notes = concat_ws(' | ', notes, 'Reason: the advance was not paid in time'),
        updated_at = now()
    where id = v_order.id;

    if v_order.owner_id is not null then
      insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
      values (
        v_order.owner_id,
        'অর্ডার বাতিল হয়েছে (' || v_order.code || ')',
        'Order Cancelled (' || v_order.code || ')',
        'এক ঘণ্টার মধ্যে অগ্রিম না আসায় অর্ডারটি বাতিল হয়েছে। চাইলে আবার অর্ডার করুন।',
        'The advance did not arrive within an hour, so the order was cancelled. You can order again.',
        jsonb_build_object('order_id', v_order.id), 'in_app'
      );
    end if;
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke execute on function public.cancel_unpaid_shop_orders() from public, anon, authenticated;

select cron.schedule('cancel-unpaid-shop-orders', '*/10 * * * *', $$select public.cancel_unpaid_shop_orders()$$);
