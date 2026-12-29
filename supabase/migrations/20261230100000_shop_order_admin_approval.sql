-- ============================================================
-- An admin approves every shop order
--
-- The advance no longer confirms an order by itself, and a shop cannot confirm one either. When an
-- order is ready (its advance or full price is paid) every active admin gets a notice. After the
-- approval the shop and the buyer are told, and the web server emails the receipt.
-- Orders that are already confirmed stay so. Needs 20261228130000_shop_order_advance.sql.
-- ============================================================

-- 1. When it was approved, and when the receipt was emailed ------------------------------
alter table public.orders
  add column if not exists approved_at timestamptz,
  add column if not exists receipt_sent_at timestamptz;

-- 2. A shop moves an order on only after the approval ------------------------------------
-- As in 20261223114000_guard_shop_order_updates.sql, without placed to confirmed
create or replace function public.guard_order_customer_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if (to_jsonb(new) - 'status' - 'payment_status' - 'updated_at')
     is distinct from (to_jsonb(old) - 'status' - 'payment_status' - 'updated_at') then
    raise exception 'Order details cannot be changed after checkout';
  end if;

  if new.status is distinct from old.status and (old.status, new.status) not in (
    ('confirmed', 'shipped'), ('shipped', 'delivered'), ('delivered', 'returned')
  ) then
    raise exception 'Invalid order status change from % to %. Use cancel_shop_order to cancel.', old.status, new.status;
  end if;

  if new.payment_status is distinct from old.payment_status
     and not (new.payment_status = 'paid' and old.payment_status = 'pending' and old.payment_method = 'cash') then
    raise exception 'Only cash orders can be marked paid by the shop';
  end if;

  return new;
end;
$$;

-- 3. The approval ------------------------------------------------------------------------
create or replace function public.approve_shop_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only an admin can approve an order' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found';
  end if;
  if v_order.status <> 'placed' then
    raise exception 'order_not_waiting';
  end if;

  -- trg_guard_order_advance refuses it while the advance is missing
  update public.orders
  set status = 'confirmed', approved_at = now(), updated_at = now()
  where id = v_order.id;

  return jsonb_build_object('success', true, 'order_id', v_order.id, 'order_code', v_order.code);
end;
$$;

revoke all on function public.approve_shop_order(uuid) from public, anon;
grant execute on function public.approve_shop_order(uuid) to authenticated;

-- 4. Who is told -------------------------------------------------------------------------
-- An order is ready when nothing has to be paid first, or when that money has arrived.
create or replace function public.order_is_ready(p_order public.orders)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p_order.status = 'placed' and (
    p_order.advance_amount <= 0
    or p_order.advance_paid_at is not null
    or (p_order.payment_status = 'paid' and p_order.payment_method <> 'cash')
  );
$$;

-- A notice that fails is reported as a warning and never stops the payment or the approval.
create or replace function public.notify_order_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid;
  v_shop public.providers%rowtype;
  v_paid numeric := case
    when new.payment_status = 'paid' then new.total
    when new.advance_paid_at is not null then new.advance_amount
    else 0
  end;
begin
  select * into v_shop from public.providers where id = new.provider_id;

  if public.order_is_ready(new) and (tg_op = 'INSERT' or not public.order_is_ready(old)) then
    for v_user in
      select distinct ur.user_id
      from public.user_roles ur
      join public.profiles p on p.id = ur.user_id
      where ur.role in ('admin', 'superadmin')
        and ur.status = 'verified'
        and p.account_status = 'active'
    loop
      perform public.notify(v_user, 'order_submitted', jsonb_build_object(
        'type', 'order_submitted',
        'order_id', new.id,
        'order_code', new.code,
        'title_bn', 'নতুন অর্ডার অনুমোদনের অপেক্ষায় (' || new.code || ')',
        'title_en', 'New order to approve (' || new.code || ')',
        'body_bn', coalesce(nullif(btrim(v_shop.name_bn), ''), v_shop.name_en) || ': মোট ৳' || new.total || ', পাওয়া গেছে ৳' || v_paid || '।',
        'body_en', coalesce(nullif(btrim(v_shop.name_en), ''), v_shop.name_bn) || ': total BDT ' || new.total || ', received BDT ' || v_paid || '.'
      ));
    end loop;
    if new.owner_id is not null and v_paid > 0 then
      perform public.notify(new.owner_id, 'order_waiting', jsonb_build_object(
        'type', 'order_waiting',
        'order_id', new.id,
        'order_code', new.code,
        'title_bn', 'পেমেন্ট পাওয়া গেছে (' || new.code || ')',
        'title_en', 'Payment received (' || new.code || ')',
        'body_bn', '৳' || v_paid || ' পাওয়া গেছে। অ্যাডমিন অনুমোদন দিলে রসিদ ইমেইলে যাবে।',
        'body_en', 'BDT ' || v_paid || ' is received. The receipt is emailed when an admin approves the order.'
      ));
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'placed' and new.status = 'confirmed' then
    for v_user in
      select x.user_id from (select new.owner_id as user_id union select v_shop.owner_user_id) x
      where x.user_id is not null
    loop
      perform public.notify(v_user, 'order_confirmed', jsonb_build_object(
        'type', 'order_confirmed',
        'order_id', new.id,
        'order_code', new.code,
        'title_bn', 'অর্ডার নিশ্চিত হয়েছে (' || new.code || ')',
        'title_en', 'Order confirmed (' || new.code || ')',
        'body_bn', 'পাওয়া গেছে ৳' || v_paid || '। বাকি ৳' || (new.total - v_paid) || ' ডেলিভারির সময় নগদ।',
        'body_en', 'Received BDT ' || v_paid || '. BDT ' || (new.total - v_paid) || ' is due in cash on delivery.'
      ));
    end loop;
  end if;
  return null;
exception when others then
  raise warning 'notify_order_progress failed: %', sqlstate;
  return null;
end;
$$;

revoke all on function public.order_is_ready(public.orders) from public, anon, authenticated;
revoke all on function public.notify_order_progress() from public, anon, authenticated;

drop trigger if exists trg_notify_order_progress on public.orders;
create trigger trg_notify_order_progress
  after insert or update of status, payment_status, advance_paid_at on public.orders
  for each row execute function public.notify_order_progress();

-- 5. The gateway records the money and leaves the order waiting ---------------------------
-- As in 20261228130000_shop_order_advance.sql, without confirming the order and its notice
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
        updated_at = now()
    where id = v_payment.order_id and advance_paid_at is null and payment_status <> 'paid'
      and status <> 'cancelled';
  else
    update public.orders
    set payment_status = 'paid',
        payment_method = v_payment.method,
        updated_at = now()
    where id = v_payment.order_id and payment_status <> 'paid' and advance_paid_at is null;
  end if;
  if not found and v_payment.order_id is not null then
    update public.payments
    set refund_status = 'requested', refund_amount = amount, refund_reason = 'Paid more than once'
    where id = v_payment.id;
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
