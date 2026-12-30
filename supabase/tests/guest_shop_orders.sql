-- ============================================================
-- Shop orders without an account
-- ============================================================

begin;

select no_plan();

-- Users: 01 somebody else, 02 owner of the shop, 03 owner of another shop
insert into auth.users (id)
  select ('af000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('af000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;

insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('af100000-0000-0000-0000-000000000002', 'af000000-0000-0000-0000-000000000002', 'pet_shop', 'Shop A', '+8801700000002', 'verified'),
  ('af100000-0000-0000-0000-000000000003', 'af000000-0000-0000-0000-000000000003', 'pet_shop', 'New shop', '+8801700000003', 'pending');
insert into public.products (id, provider_id, name_bn, name_en, category, price, sale_price, stock, is_active) values
  ('af200000-0000-0000-0000-000000000002', 'af100000-0000-0000-0000-000000000002', 'ক', 'A food', 'food', 500, 400, 30, true),
  ('af200000-0000-0000-0000-000000000022', 'af100000-0000-0000-0000-000000000002', 'খ', 'A toy', 'toys', 100, null, 1, true),
  ('af200000-0000-0000-0000-000000000003', 'af100000-0000-0000-0000-000000000003', 'গ', 'New food', 'food', 500, null, 10, true);

create function pg_temp.act_as(p_role text, p_user text default null) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', coalesce(p_user, ''), true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

create function pg_temp.guest_buys(
  p_quantity int, p_ref uuid default gen_random_uuid(), p_phone text default '01711111111',
  p_product text default 'af200000-0000-0000-0000-000000000002', p_shop text default 'af100000-0000-0000-0000-000000000002',
  p_fee numeric default 60
) returns jsonb language sql as $$
  select public.create_guest_order_with_email('Guest@Example.com', p_shop::uuid, 'House 1, Road 2, Dhaka', p_phone,
    jsonb_build_array(jsonb_build_object('product_id', p_product, 'quantity', p_quantity)), p_fee, p_ref, 'Customer: Guest');
$$;

-- ---------- Who may call it ----------
select pg_temp.act_as('anon');
select throws_ok($$ select pg_temp.guest_buys(1) $$, '42501', null, 'a visitor cannot call the function directly');
select pg_temp.act_as('authenticated', 'af000000-0000-0000-0000-000000000001');
select throws_ok($$ select pg_temp.guest_buys(1) $$, '42501', null, 'neither can a signed-in person');

-- ---------- The web server places orders ----------
select pg_temp.act_as('service_role');
select is(pg_temp.guest_buys(2, 'af300000-0000-0000-0000-000000000001')->>'total', '860.00', 'the database works out the price, with the sale price');
select is(pg_temp.guest_buys(2, 'af300000-0000-0000-0000-000000000001')->>'total', '860.00', 'a retry is answered');
select is((select count(*)::int from public.orders where owner_id is null), 1, 'and is not a second order');
select is((select stock from public.products where id = 'af200000-0000-0000-0000-000000000002'), 28, 'the stock goes down once');
select is((select phone from public.orders where owner_id is null), '+8801711111111', 'the number is stored in one form');
select is((select guest_email from public.orders where owner_id is null), 'guest@example.com', 'the email address is kept');
select throws_ok($$ select pg_temp.guest_buys(11) $$, 'At most 10 of one product without an account', 'a guest cannot empty the stock');
select throws_ok($$ select pg_temp.guest_buys(2, p_product => 'af200000-0000-0000-0000-000000000022') $$, 'P0001', null, 'not more than there is');
select throws_ok($$ select pg_temp.guest_buys(0) $$, 'P0001', null, 'not zero');
select throws_ok($$ select pg_temp.guest_buys(1, p_phone => '12345') $$, 'A valid mobile number is required', 'a wrong number is refused');
select throws_ok($$ select pg_temp.guest_buys(1, p_fee => 0) $$, 'Invalid delivery fee', 'the delivery fee cannot be removed');
select throws_ok($$ select pg_temp.guest_buys(1, p_product => 'af200000-0000-0000-0000-000000000003', p_shop => 'af100000-0000-0000-0000-000000000003') $$,
  'This shop is not taking orders right now', 'an unverified shop gets no orders');
select lives_ok($$ select pg_temp.guest_buys(1) from generate_series(1, 4) $$, 'five orders may wait');
select throws_ok($$ select pg_temp.guest_buys(1) $$, 'Too many open orders for this number', 'a sixth may not');
select lives_ok($$ select pg_temp.guest_buys(1, p_phone => '+8801722222222') $$, 'another number is not affected');

-- ---------- Other people ----------
select pg_temp.act_as('anon');
select is_empty($$ select id from public.orders $$, 'a visitor cannot read orders');
select pg_temp.act_as('authenticated', 'af000000-0000-0000-0000-000000000001');
select is_empty($$ select id from public.orders $$, 'another person cannot read a guest order');
reset role;
create temporary table guest_order as select id from public.orders where client_ref = 'af300000-0000-0000-0000-000000000001';
grant select on guest_order to authenticated;
select pg_temp.act_as('authenticated', 'af000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.cancel_shop_order((select id from guest_order)) $$, 'Unauthorized to cancel this order', 'another person cannot cancel it');
select throws_ok($$ select public.init_order_online_payment((select id from guest_order)) $$, 'Unauthorized to pay for this order', 'or change how it is paid');

-- ---------- The shop ----------
select pg_temp.act_as('authenticated', 'af000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.orders), 6, 'the shop sees its guest orders');
select is((select count(*)::int from public.notifications where title_en like 'New Shop Order%'), 6, 'and is told about each one');
select lives_ok($$ select public.cancel_shop_order((select id from guest_order), 'Out of stock') $$, 'the shop can cancel one');
select is((select stock from public.products where id = 'af200000-0000-0000-0000-000000000002'), 25, 'which returns the stock');
select throws_ok($$ update public.orders set status = 'confirmed' where status = 'placed' $$, 'The advance has not been paid yet', 'the shop cannot confirm before the advance');

-- ---------- While online payment is off, the web server drops the advance ----------
create temporary table cash_order as
  select id from public.orders where phone = '+8801722222222' and owner_id is null;
grant select on cash_order to service_role;
select pg_temp.act_as('service_role');
select lives_ok($$ update public.orders set advance_amount = 0 where id = (select id from cash_order) $$, 'the server drops the advance');
select pg_temp.act_as('authenticated', 'af000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.notifications where data ->> 'type' = 'order_to_approve'), 1, 'the shop is asked to approve it at once');
select lives_ok($$ select public.approve_shop_order((select id from cash_order)) $$, 'and approves it');
select is((select status::text from public.orders where id = (select id from cash_order)), 'confirmed', 'the order is confirmed');

reset role;
select throws_ok($$ update public.orders set payment_method = 'card' where owner_id is null $$, '23514', null, 'a guest order is always cash');

select * from finish();

rollback;
