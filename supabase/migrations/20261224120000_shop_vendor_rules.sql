-- ============================================================
-- Rules a shop cannot get around from the browser
--
-- 1. Only a verified shop's products are on sale. An unverified or suspended shop can
--    still prepare hidden products, and can still finish the orders it already has.
-- 2. A sale price is below the normal price, and a product has a name in both languages.
-- 3. The customer's phone number stays on the order, and is not copied into a notification.
-- ============================================================

-- 1. Products on sale -----------------------------------------------------------
-- Verified providers are public, so this lookup works for visitors too.
drop policy if exists "products: public view active" on public.products;
create policy "products: public view active"
  on public.products for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.providers p
      where p.id = products.provider_id
        and (p.owner_user_id = auth.uid() or (products.is_active and p.verification = 'verified'))
    )
  );

drop policy if exists "products: provider manage own" on public.products;
create policy "products: provider manage own"
  on public.products for all to authenticated
  using (
    public.is_admin()
    or exists (
      select 1 from public.providers p
      where p.id = products.provider_id and p.owner_user_id = auth.uid()
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.providers p
      where p.id = products.provider_id
        and p.owner_user_id = auth.uid()
        and (not products.is_active or p.verification = 'verified')
    )
  );

-- 2. Product details ------------------------------------------------------------
update public.products set sale_price = null where sale_price >= price;
update public.products
set name_bn = coalesce(nullif(btrim(name_bn), ''), nullif(btrim(name_en), ''), '-'),
    name_en = coalesce(nullif(btrim(name_en), ''), nullif(btrim(name_bn), ''), '-')
where btrim(name_bn) = '' or btrim(name_en) = '';

alter table public.products
  add constraint products_sale_below_price check (sale_price is null or sale_price < price),
  add constraint products_named check (btrim(name_bn) <> '' and btrim(name_en) <> '');

-- 3. Placing an order -------------------------------------------------------------
-- As in 20261223127000, plus the verified check and without the phone in the notification.
create or replace function public.create_shop_order(p_provider_id uuid, p_address_id uuid DEFAULT NULL::uuid, p_shipping_address text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_items jsonb DEFAULT '[]'::jsonb, p_payment_method payment_method DEFAULT 'cash'::payment_method, p_delivery_fee numeric DEFAULT 60.00, p_notes text DEFAULT NULL::text, p_client_ref uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_caller_id uuid;
  v_provider record;
  v_existing public.orders%rowtype;
  v_order_id uuid;
  v_order_code text;
  v_item record;
  v_product record;
  v_subtotal numeric(10,2) := 0;
  v_total numeric(10,2) := 0;
  v_delivery_fee numeric(10,2) := coalesce(p_delivery_fee, 60.00);
  v_shipping text;
  v_phone text;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required to place an order';
  end if;

  -- The same order sent again (a retry or a double tap) returns the first one
  if p_client_ref is not null then
    perform pg_advisory_xact_lock(hashtextextended(v_caller_id::text || p_client_ref::text, 0));
    select * into v_existing from public.orders
    where owner_id = v_caller_id and client_ref = p_client_ref;
    if found then
      return jsonb_build_object(
        'success', true,
        'order_id', v_existing.id,
        'order_code', v_existing.code,
        'subtotal', v_existing.subtotal,
        'delivery_fee', v_existing.delivery_fee,
        'total', v_existing.total,
        'payment_method', v_existing.payment_method,
        'payment_status', v_existing.payment_status,
        'status', v_existing.status
      );
    end if;
  end if;

  -- 60 inside Dhaka, 120 elsewhere (features/shop/CheckoutModal.tsx)
  if v_delivery_fee not in (60, 120) then
    raise exception 'Invalid delivery fee';
  end if;

  select * into v_provider from public.providers where id = p_provider_id;
  if not found then
    raise exception 'Shop provider not found';
  end if;
  if v_provider.verification <> 'verified' then
    raise exception 'This shop is not taking orders right now';
  end if;

  if p_items is null or jsonb_array_length(p_items) = 0 then
    raise exception 'Order must contain at least one product item';
  end if;

  if p_shipping_address is not null and trim(p_shipping_address) <> '' then
    v_shipping := trim(p_shipping_address);
  elsif p_address_id is not null then
    select address_line into v_shipping from public.addresses where id = p_address_id and user_id = v_caller_id;
    if v_shipping is null then
      raise exception 'Shipping address not found';
    end if;
  else
    raise exception 'Shipping address is required';
  end if;

  if p_phone is not null and trim(p_phone) <> '' then
    v_phone := trim(p_phone);
  else
    select phone into v_phone from public.profiles where id = v_caller_id;
    if v_phone is null or trim(v_phone) = '' then
      raise exception 'Contact phone number is required';
    end if;
  end if;

  v_order_code := 'PR-ORD-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));

  if exists (
    select 1 from jsonb_to_recordset(p_items) as x(product_id uuid, quantity int)
    where x.product_id is null or x.quantity is null or x.quantity <= 0
  ) then
    raise exception 'Every order item must have a valid product_id and positive quantity';
  end if;

  for v_item in
    select product_id, sum(quantity)::int as quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity int)
    group by product_id
  loop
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

    v_subtotal := v_subtotal + (coalesce(v_product.sale_price, v_product.price) * v_item.quantity);
  end loop;

  v_total := v_subtotal + v_delivery_fee;

  insert into public.orders (
    code, owner_id, provider_id, address_id, shipping_address, phone,
    status, subtotal, delivery_fee, total, payment_method, payment_status, notes, client_ref
  ) values (
    v_order_code, v_caller_id, p_provider_id, p_address_id, v_shipping, v_phone,
    'placed', v_subtotal, v_delivery_fee, v_total, p_payment_method, 'pending', p_notes, p_client_ref
  )
  returning id into v_order_id;

  for v_item in
    select product_id, sum(quantity)::int as quantity
    from jsonb_to_recordset(p_items) as x(product_id uuid, quantity int)
    group by product_id
  loop
    select * into v_product from public.products where id = v_item.product_id;

    insert into public.order_items (order_id, product_id, quantity, unit_price)
    values (v_order_id, v_item.product_id, v_item.quantity, coalesce(v_product.sale_price, v_product.price));

    update public.products
    set stock = stock - v_item.quantity
    where id = v_item.product_id;
  end loop;

  insert into public.notifications (
    user_id, title_bn, title_en, body_bn, body_en, data, channel
  ) values (
    v_caller_id,
    'অর্ডার সফলভাবে গ্রহণ করা হয়েছে (' || v_order_code || ')',
    'Order Placed Successfully (' || v_order_code || ')',
    'আপনার ৳' || v_total::text || ' মূল্যের অর্ডারটি গ্রহণ করা হয়েছে। ডেলিভারির সময় আপনাকে অবহিত করা হবে।',
    'Your order of BDT ' || v_total::text || ' has been placed. You will be notified when shipped.',
    jsonb_build_object('order_id', v_order_id, 'order_code', v_order_code, 'total', v_total),
    'in_app'
  );

  if v_provider.owner_user_id is not null and v_provider.owner_user_id <> v_caller_id then
    insert into public.notifications (
      user_id, title_bn, title_en, body_bn, body_en, data, channel
    ) values (
      v_provider.owner_user_id,
      'নতুন শপ অর্ডার প্রাপ্তি (' || v_order_code || ')',
      'New Shop Order Received (' || v_order_code || ')',
      '৳' || v_total::text || ' এর একটি নতুন অর্ডার এসেছে।',
      'A new order of BDT ' || v_total::text || ' has come in.',
      jsonb_build_object('order_id', v_order_id, 'order_code', v_order_code, 'total', v_total),
      'in_app'
    );
  end if;

  return jsonb_build_object(
    'success', true,
    'order_id', v_order_id,
    'order_code', v_order_code,
    'subtotal', v_subtotal,
    'delivery_fee', v_delivery_fee,
    'total', v_total,
    'payment_method', p_payment_method,
    'payment_status', 'pending',
    'status', 'placed'
  );
end;
$function$;

-- 4. Numbers for the shop's dashboard ---------------------------------------------
-- Runs as the caller, so row security still decides what is counted.
create or replace function public.get_shop_overview(p_provider_id uuid)
returns jsonb
language sql
stable
set search_path = public
as $$
  select jsonb_build_object(
    'newOrders', (
      select count(*) from public.orders
      where provider_id = p_provider_id and status = 'placed'
    ),
    'lowStock', (
      select count(*) from public.products
      where provider_id = p_provider_id and is_active and stock <= 5
    ),
    'monthEarnings', (
      select coalesce(sum(net_amount), 0) from public.provider_earnings_ledger
      where provider_id = p_provider_id
        and created_at >= date_trunc('month', now() at time zone 'Asia/Dhaka') at time zone 'Asia/Dhaka'
    )
  );
$$;

revoke execute on function public.get_shop_overview(uuid) from public, anon;
grant execute on function public.get_shop_overview(uuid) to authenticated;
