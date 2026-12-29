-- Shop orders without an account: cash on delivery only.
--
-- A guest order has no owner_id. It is placed by the web server with the service key, which limits
-- how often one visitor may order. Nobody can call the function from a browser or phone directly.
-- Only the shop and admins can read a guest order (the select policy compares owner_id with auth.uid()).

-- 1. Orders without an owner -------------------------------------------------------
alter table public.orders alter column owner_id drop not null;

-- Online payment belongs to an account, so a guest always pays cash
alter table public.orders drop constraint if exists orders_guest_pays_cash;
alter table public.orders add constraint orders_guest_pays_cash
  check (owner_id is not null or payment_method = 'cash');

create unique index if not exists orders_guest_client_ref_key
  on public.orders (client_ref) where owner_id is null and client_ref is not null;

-- 2. Placing one -------------------------------------------------------------------
create or replace function public.create_guest_shop_order(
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
  v_provider record;
  v_order public.orders%rowtype;
  v_item record;
  v_product record;
  v_subtotal numeric(10,2) := 0;
  v_shipping text := trim(coalesce(p_shipping_address, ''));
  v_phone text := '+88' || right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 11);
begin
  if v_phone !~ '^\+8801[3-9][0-9]{8}$' then
    raise exception 'A valid mobile number is required';
  end if;
  if length(v_shipping) < 5 then
    raise exception 'Shipping address is required';
  end if;
  if p_client_ref is null then
    raise exception 'An order reference is required';
  end if;
  -- 60 inside Dhaka, 120 elsewhere (features/shop/CheckoutModal.tsx)
  if p_delivery_fee is null or p_delivery_fee not in (60, 120) then
    raise exception 'Invalid delivery fee';
  end if;

  -- One order at a time for each number, so the checks below cannot be raced
  perform pg_advisory_xact_lock(hashtextextended('guest-order:' || v_phone, 0));

  -- The same order sent again (a retry or a double tap) returns the first one
  select * into v_order from public.orders
  where owner_id is null and client_ref = p_client_ref and phone = v_phone;
  if not found then
    if (
      select count(*) from public.orders
      where owner_id is null and phone = v_phone and status = 'placed'
    ) >= 5 then
      raise exception 'Too many open orders for this number';
    end if;

    select * into v_provider from public.providers where id = p_provider_id;
    if not found or v_provider.verification is distinct from 'verified' then
      raise exception 'This shop is not taking orders right now';
    end if;

    if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
      raise exception 'Order must contain at least one product item';
    end if;
    if exists (
      select 1 from jsonb_to_recordset(p_items) as x(product_id uuid, quantity int)
      where x.product_id is null or x.quantity is null or x.quantity <= 0
    ) then
      raise exception 'Every order item must have a valid product_id and positive quantity';
    end if;

    for v_item in
      select product_id, sum(quantity) as quantity
      from jsonb_to_recordset(p_items) as x(product_id uuid, quantity int)
      group by product_id
      order by product_id
    loop
      -- Nobody is known behind a guest order, so it cannot empty a shop's stock
      if v_item.quantity > 10 then
        raise exception 'At most 10 of one product without an account';
      end if;

      select * into v_product from public.products
      where id = v_item.product_id and provider_id = p_provider_id and is_active = true
      for update;
      if not found then
        raise exception 'Product % is not available from this provider', v_item.product_id;
      end if;
      if v_product.stock < v_item.quantity then
        raise exception 'Insufficient stock for product % (available: %, requested: %)',
          v_product.name_bn, v_product.stock, v_item.quantity;
      end if;

      v_subtotal := v_subtotal + coalesce(v_product.sale_price, v_product.price) * v_item.quantity;
    end loop;

    insert into public.orders (
      code, owner_id, provider_id, shipping_address, phone,
      status, subtotal, delivery_fee, total, payment_method, payment_status, notes, client_ref
    ) values (
      'PR-ORD-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
      null, p_provider_id, v_shipping, v_phone,
      'placed', v_subtotal, p_delivery_fee, v_subtotal + p_delivery_fee, 'cash', 'pending', p_notes, p_client_ref
    )
    returning * into v_order;

    for v_item in
      select product_id, sum(quantity)::int as quantity
      from jsonb_to_recordset(p_items) as x(product_id uuid, quantity int)
      group by product_id
    loop
      insert into public.order_items (order_id, product_id, quantity, unit_price)
      select v_order.id, p.id, v_item.quantity, coalesce(p.sale_price, p.price)
      from public.products p where p.id = v_item.product_id;

      update public.products set stock = stock - v_item.quantity where id = v_item.product_id;
    end loop;

    if v_provider.owner_user_id is not null then
      insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
      values (
        v_provider.owner_user_id,
        'নতুন শপ অর্ডার প্রাপ্তি (' || v_order.code || ')',
        'New Shop Order Received (' || v_order.code || ')',
        '৳' || v_order.total::text || ' এর একটি নতুন অর্ডার এসেছে।',
        'A new order of BDT ' || v_order.total::text || ' has come in.',
        jsonb_build_object('order_id', v_order.id, 'order_code', v_order.code, 'total', v_order.total),
        'in_app'
      );
    end if;
  end if;

  return jsonb_build_object(
    'success', true,
    'order_id', v_order.id,
    'order_code', v_order.code,
    'subtotal', v_order.subtotal,
    'delivery_fee', v_order.delivery_fee,
    'total', v_order.total,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'status', v_order.status
  );
end;
$$;

revoke all on function public.create_guest_shop_order(uuid, text, text, jsonb, numeric, uuid, text)
  from public, anon, authenticated;
grant execute on function public.create_guest_shop_order(uuid, text, text, jsonb, numeric, uuid, text)
  to service_role;

-- 3. Functions that compare the owner ----------------------------------------------
-- "owner_id <> caller" is null for a guest order, which let anyone signed in through.
create or replace function public.cancel_shop_order(
  p_order_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid;
  v_order record;
  v_item record;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required to cancel an order';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'Order not found';
  end if;

  -- Caller must be owner, provider, or admin
  if v_order.owner_id is distinct from v_caller_id and not public.is_admin() then
    if not exists (select 1 from public.providers p where p.id = v_order.provider_id and p.owner_user_id = v_caller_id) then
      raise exception 'Unauthorized to cancel this order';
    end if;
  end if;

  if v_order.status not in ('placed', 'confirmed') then
    raise exception 'Cannot cancel order in % status', v_order.status;
  end if;

  -- Restore product stock
  for v_item in select product_id, quantity from public.order_items where order_id = p_order_id
  loop
    update public.products
    set stock = stock + v_item.quantity
    where id = v_item.product_id;
  end loop;

  -- Mark order cancelled
  update public.orders
  set status = 'cancelled',
      notes = case when p_reason is not null then coalesce(notes || ' | Reason: ' || p_reason, p_reason) else notes end,
      updated_at = now()
  where id = p_order_id;

  -- Customer notification. A guest has no account to notify.
  if v_order.owner_id is not null then
    insert into public.notifications (
      user_id,
      title_bn,
      title_en,
      body_bn,
      body_en,
      data,
      channel
    ) values (
      v_order.owner_id,
      'অর্ডার বাতিল হয়েছে (' || v_order.code || ')',
      'Order Cancelled (' || v_order.code || ')',
      'আপনার অর্ডার ' || v_order.code || ' বাতিল করা হয়েছে।',
      'Your order ' || v_order.code || ' has been cancelled.',
      jsonb_build_object('order_id', p_order_id, 'reason', p_reason),
      'in_app'
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'order_id', p_order_id,
    'status', 'cancelled'
  );
end;
$$;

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

  if v_order.owner_id is distinct from v_caller_id and not public.is_admin() then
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
