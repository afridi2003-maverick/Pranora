-- A cash order whose advance was never started goes to an admin instead of being cancelled.
begin;
select no_plan();

-- Users: 01 buyer, 02 owner of the shop, 04 admin
insert into auth.users (id)
  select ('b0000000-0000-0000-0000-00000000000' || n)::uuid from unnest(array[1, 2, 4]) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('b0000000-0000-0000-0000-00000000000' || n)::uuid from unnest(array[1, 2, 4]) n
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status) values
  ('b0000000-0000-0000-0000-000000000004', 'admin', 'verified');
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('b0100000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'pet_shop', 'Shop A', '+8801700000002', 'verified');
insert into public.products (id, provider_id, name_bn, name_en, category, price, stock, is_active) values
  ('b0200000-0000-0000-0000-000000000002', 'b0100000-0000-0000-0000-000000000002', 'ক', 'A food', 'food', 500, 100, true);

create temporary table made (label text primary key, id uuid);
grant all on made to authenticated, service_role;

create function pg_temp.act_as(p_role text, p_user int default null) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'b0000000-0000-0000-0000-00000000000' || p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', coalesce('b0000000-0000-0000-0000-00000000000' || p_user, ''), true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

create function pg_temp.order_of(p_label text) returns public.orders language sql security definer as $$
  select o.* from public.orders o join made m on m.id = o.id where m.label = p_label;
$$;

create function pg_temp.told() returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where user_id = 'b0000000-0000-0000-0000-000000000004' and data ->> 'type' = 'order_submitted';
$$;

select pg_temp.act_as('authenticated', 1);
insert into made (label, id)
select l, (public.create_shop_order(
  p_provider_id => 'b0100000-0000-0000-0000-000000000002', p_shipping_address => 'House 1, Road 2',
  p_phone => '+8801711111111', p_delivery_fee => 60,
  p_items => '[{"product_id":"b0200000-0000-0000-0000-000000000002","quantity":1}]')->>'order_id')::uuid
from unnest(array['cash', 'started', 'new']) l;
select public.init_order_advance_payment((select id from made where label = 'started'), 'bkash');
select throws_ok($$ select public.release_cash_orders() $$, '42501', null, 'a buyer cannot drop the advance');

select pg_temp.act_as('service_role');
insert into made (label, id)
select 'guest', (public.create_guest_order_with_email('a@example.com', 'b0100000-0000-0000-0000-000000000002', 'House 1, Road 2', '01711111111',
  '[{"product_id":"b0200000-0000-0000-0000-000000000002","quantity":1}]', 60, 'b0300000-0000-0000-0000-000000000001')->>'order_id')::uuid;
reset role;
update public.orders set created_at = now() - interval '3 minutes' where id in (select id from made where label <> 'new');

select is(public.release_cash_orders(), 1, 'only the cash order without a payment is released');
select is(public.release_cash_orders(), 0, 'and only once');
select is((pg_temp.order_of('cash')).advance_amount, 0.00, 'it needs no advance');
select is((pg_temp.order_of('cash')).status::text, 'placed', 'and waits');
select is((pg_temp.order_of('started')).advance_amount, 60.00, 'an advance that was started is still due');
select is((pg_temp.order_of('new')).advance_amount, 60.00, 'a new order gets time to start it');
select is((pg_temp.order_of('guest')).advance_amount, 60.00, 'an order without an account still needs one');
select is(pg_temp.told(), 1, 'an admin is told once');

update public.orders set created_at = now() - interval '2 hours' where id in (select id from made where label in ('cash', 'started'));
select is(public.cancel_unpaid_shop_orders(), 1, 'an hour later only the started one is cancelled');
select is((pg_temp.order_of('started')).status::text, 'cancelled', 'that one');

select pg_temp.act_as('authenticated', 2);
select throws_ok($$ update public.orders set status = 'confirmed' where id = (select id from made where label = 'cash') $$, 'P0001', null, 'the shop cannot confirm it');
select pg_temp.act_as('authenticated', 4);
select lives_ok($$ select public.approve_shop_order((select id from made where label = 'cash')) $$, 'an admin approves it');
select is((pg_temp.order_of('cash')).status::text, 'confirmed', 'and it is confirmed');

select * from finish();
rollback;
