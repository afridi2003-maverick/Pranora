-- ============================================================
-- Vendor access: a shop manages only its own products and orders
-- ============================================================

begin;

select no_plan();

-- Users: 01 customer, 02 owner of shop A, 03 owner of shop B, 04 owner of an unverified shop
insert into auth.users (id)
  select ('ae000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('ae000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status)
  select ('ae000000-0000-0000-0000-00000000000' || n)::uuid, 'provider', 'verified' from generate_series(2, 4) n
on conflict do nothing;

insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('ae100000-0000-0000-0000-000000000002', 'ae000000-0000-0000-0000-000000000002', 'pet_shop', 'Shop A', '+8801700000002', 'verified'),
  ('ae100000-0000-0000-0000-000000000003', 'ae000000-0000-0000-0000-000000000003', 'pet_shop', 'Shop B', '+8801700000003', 'verified'),
  ('ae100000-0000-0000-0000-000000000004', 'ae000000-0000-0000-0000-000000000004', 'pet_shop', 'New shop', '+8801700000004', 'pending');

-- The last product was put on sale before its shop lost its verification
insert into public.products (id, provider_id, name_bn, name_en, category, price, stock, is_active) values
  ('ae200000-0000-0000-0000-000000000002', 'ae100000-0000-0000-0000-000000000002', 'ক', 'A food', 'food', 500, 10, true),
  ('ae200000-0000-0000-0000-000000000003', 'ae100000-0000-0000-0000-000000000003', 'খ', 'B food', 'food', 500, 10, true),
  ('ae200000-0000-0000-0000-000000000033', 'ae100000-0000-0000-0000-000000000003', 'গ', 'B hidden', 'food', 500, 10, false),
  ('ae200000-0000-0000-0000-000000000004', 'ae100000-0000-0000-0000-000000000004', 'ঘ', 'New food', 'food', 500, 10, true);

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;

create function pg_temp.buy(p_shop text, p_product text, p_method public.payment_method) returns jsonb language sql as $$
  select public.create_shop_order(p_shop::uuid, null, 'House 1, Road 2, Dhaka', '01711111111',
    jsonb_build_array(jsonb_build_object('product_id', p_product, 'quantity', 2)), p_method);
$$;

-- ---------- The customer ----------
select pg_temp.act_as('ae000000-0000-0000-0000-000000000001');
select is_empty($$ select id from public.products where provider_id = 'ae100000-0000-0000-0000-000000000004' $$, 'an unverified shop''s products are not on sale');
select throws_ok($$ select pg_temp.buy('ae100000-0000-0000-0000-000000000004', 'ae200000-0000-0000-0000-000000000004', 'cash') $$, 'This shop is not taking orders right now', 'nobody can order from an unverified shop');
select lives_ok($$ select pg_temp.buy('ae100000-0000-0000-0000-000000000002', 'ae200000-0000-0000-0000-000000000002', 'cash') $$, 'a customer orders with cash');
select lives_ok($$ select pg_temp.buy('ae100000-0000-0000-0000-000000000002', 'ae200000-0000-0000-0000-000000000002', 'card') $$, 'a customer orders with a card');
select lives_ok($$ select pg_temp.buy('ae100000-0000-0000-0000-000000000003', 'ae200000-0000-0000-0000-000000000003', 'cash') $$, 'a customer orders from another shop');
select is_empty($$ update public.orders set status = 'confirmed' returning id $$, 'a customer cannot move an order forward');

-- ---------- The owner of shop A ----------
select pg_temp.act_as('ae000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.orders), 2, 'a shop sees only its own orders');
select is_empty($$ select id from public.order_items where product_id = 'ae200000-0000-0000-0000-000000000003' $$, 'a shop cannot read another shop''s order items');
select is_empty($$ update public.orders set status = 'confirmed' where provider_id = 'ae100000-0000-0000-0000-000000000003' returning id $$, 'a shop cannot change another shop''s order');
select is_empty($$ select id from public.products where id = 'ae200000-0000-0000-0000-000000000033' $$, 'a shop cannot see another shop''s hidden product');
select is_empty($$ update public.products set price = 1 where provider_id = 'ae100000-0000-0000-0000-000000000003' returning id $$, 'a shop cannot change another shop''s product');
select throws_ok($$ insert into public.products (provider_id, name_bn, name_en, category, price) values ('ae100000-0000-0000-0000-000000000003', 'x', 'x', 'food', 1) $$, '42501', null, 'a shop cannot add a product to another shop');
select throws_ok($$ update public.products set provider_id = 'ae100000-0000-0000-0000-000000000003' where id = 'ae200000-0000-0000-0000-000000000002' $$, '42501', null, 'a shop cannot move a product to another shop');
select is_empty($$ select id from public.notifications where body_en like '%01711111111%' or body_bn like '%01711111111%' $$, 'the new order notification does not carry the customer''s phone');
select is((select count(*)::int from public.notifications where title_en like 'New Shop Order%'), 2, 'the shop is still told about each order');
select is(public.get_shop_overview('ae100000-0000-0000-0000-000000000002')->>'newOrders', '2', 'the overview counts new orders');
select is(public.get_shop_overview('ae100000-0000-0000-0000-000000000003')->>'newOrders', '0', 'the overview shows nothing about another shop''s orders');

select throws_ok($$ update public.orders set payment_status = 'paid' where payment_method = 'card' $$, 'Only cash orders can be marked paid by the shop', 'a shop cannot mark an online payment paid');
select throws_ok($$ update public.orders set total = 1 where payment_method = 'cash' $$, 'Order details cannot be changed after checkout', 'a shop cannot change an order''s total');
select throws_ok($$ update public.orders set status = 'delivered' where payment_method = 'cash' $$, 'P0001', null, 'a shop cannot skip steps');
select throws_ok($$ update public.orders set status = 'cancelled' where payment_method = 'cash' $$, 'P0001', null, 'a shop cannot cancel without returning the stock');
-- The gateway confirmed the advance (shop_order_advance.sql tests that part)
reset role;
update public.orders set advance_paid_at = now() where payment_method = 'cash';
select pg_temp.act_as('ae000000-0000-0000-0000-000000000002');
select throws_ok($$ update public.orders set status = 'confirmed' where payment_method = 'cash' $$, 'P0001', null, 'a shop cannot confirm an order itself');
-- An admin approved it (shop_order_approval.sql tests that part)
reset role;
update public.orders set status = 'confirmed' where payment_method = 'cash';
select pg_temp.act_as('ae000000-0000-0000-0000-000000000002');
select lives_ok($$ update public.orders set status = 'shipped' where payment_method = 'cash' $$, 'a shop ships an order');
select lives_ok($$ update public.orders set status = 'delivered' where payment_method = 'cash' $$, 'a shop delivers an order');
select lives_ok($$ update public.orders set payment_status = 'paid' where payment_method = 'cash' $$, 'a shop marks cash as received');
select lives_ok($$ select public.cancel_shop_order((select id from public.orders where payment_method = 'card'), 'Out of stock') $$, 'a shop cancels through the function');
select is((select stock from public.products where id = 'ae200000-0000-0000-0000-000000000002'), 8, 'cancelling returns the stock');

select throws_ok($$ update public.products set sale_price = 500 where id = 'ae200000-0000-0000-0000-000000000002' $$, '23514', null, 'a sale price must be below the price');
select throws_ok($$ update public.products set price = -1 where id = 'ae200000-0000-0000-0000-000000000002' $$, '23514', null, 'a price cannot be negative');
select throws_ok($$ update public.products set stock = -1 where id = 'ae200000-0000-0000-0000-000000000002' $$, '23514', null, 'stock cannot be negative');
select throws_ok($$ update public.products set name_en = ' ' where id = 'ae200000-0000-0000-0000-000000000002' $$, '23514', null, 'a product needs both names');
select throws_ok($$ delete from public.products where id = 'ae200000-0000-0000-0000-000000000002' $$, null, null, 'an ordered product cannot be deleted');

-- ---------- The owner of the unverified shop ----------
select pg_temp.act_as('ae000000-0000-0000-0000-000000000004');
select throws_ok($$ insert into public.products (provider_id, name_bn, name_en, category, price) values ('ae100000-0000-0000-0000-000000000004', 'x', 'x', 'food', 1) $$, '42501', null, 'an unverified shop cannot publish a product');
select lives_ok($$ insert into public.products (provider_id, name_bn, name_en, category, price, is_active) values ('ae100000-0000-0000-0000-000000000004', 'x', 'x', 'food', 1, false) $$, 'an unverified shop can prepare a hidden product');
select throws_ok($$ update public.products set is_active = true where name_en = 'x' $$, '42501', null, 'an unverified shop cannot publish it later either');
select lives_ok($$ update public.products set is_active = false where id = 'ae200000-0000-0000-0000-000000000004' $$, 'an unverified shop can take a product down');
select throws_ok($$ update public.providers set verification = 'verified' where id = 'ae100000-0000-0000-0000-000000000004' $$, null, null, 'a shop cannot verify itself');

reset role;
select * from finish();

rollback;
