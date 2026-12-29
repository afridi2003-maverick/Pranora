-- The owner of the shop approves its orders, and nobody else can.
begin;
select no_plan();

-- Users: 01 buyer, 02 owner of the shop, 03 owner of another shop, 04 admin, 05 superadmin
insert into auth.users (id)
  select ('af000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('af000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status) values
  ('af000000-0000-0000-0000-000000000004', 'admin', 'verified'),
  ('af000000-0000-0000-0000-000000000005', 'superadmin', 'verified');
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('af100000-0000-0000-0000-000000000002', 'af000000-0000-0000-0000-000000000002', 'pet_shop', 'Shop A', '+8801700000002', 'verified'),
  ('af100000-0000-0000-0000-000000000003', 'af000000-0000-0000-0000-000000000003', 'pet_shop', 'Shop B', '+8801700000003', 'verified');
insert into public.products (id, provider_id, name_bn, name_en, category, price, stock, is_active) values
  ('af200000-0000-0000-0000-000000000002', 'af100000-0000-0000-0000-000000000002', 'ক', 'A food', 'food', 500, 100, true);

create temporary table made (label text primary key, id uuid, tran text);
grant all on made to anon, authenticated, service_role;

create function pg_temp.act_as(p_role text, p_user int default null) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'af000000-0000-0000-0000-00000000000' || p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', coalesce('af000000-0000-0000-0000-00000000000' || p_user, ''), true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

create function pg_temp.order_of(p_label text) returns public.orders language sql security definer as $$
  select o.* from public.orders o join made m on m.id = o.id where m.label = p_label;
$$;

create function pg_temp.notices(p_user int, p_type text) returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where user_id = ('af000000-0000-0000-0000-00000000000' || p_user)::uuid and data ->> 'type' = p_type;
$$;

create function pg_temp.approve(p_label text) returns jsonb language sql as $$
  select public.approve_shop_order((select id from made where label = p_label));
$$;

select pg_temp.act_as('authenticated', 1);
insert into made (label, id)
select l, (public.create_shop_order(
  p_provider_id => 'af100000-0000-0000-0000-000000000002', p_shipping_address => 'House 1, Road 2',
  p_phone => '+8801711111111', p_delivery_fee => 60,
  p_items => '[{"product_id":"af200000-0000-0000-0000-000000000002","quantity":1}]')->>'order_id')::uuid
from unnest(array['paid', 'unpaid', 'refused']) l;
select is(pg_temp.notices(2, 'order_to_approve'), 0, 'an order without its advance is not announced yet');

-- ---------- The advance arrives ----------
update made set tran = public.init_order_advance_payment(id, 'bkash')->>'transactionId' where label in ('paid', 'refused');
select pg_temp.act_as('service_role');
select public.verify_and_complete_payment(tran, 'val-' || label, '{"amount":60,"currency":"BDT"}') from made where tran is not null;
select public.verify_and_complete_payment(tran, 'val-' || label, '{"amount":60,"currency":"BDT"}') from made where label = 'paid';
select is(pg_temp.notices(2, 'order_to_approve'), 2, 'the shop is told once about each paid order');
select is(pg_temp.notices(3, 'order_to_approve'), 0, 'another shop is not');
select is(pg_temp.notices(4, 'order_to_approve') + pg_temp.notices(4, 'order_submitted'), 0, 'nor an admin');
select is(pg_temp.notices(1, 'order_waiting'), 2, 'the buyer hears that the money arrived');
select throws_ok($$ select pg_temp.approve('paid') $$, null, null, 'the server key cannot approve');

-- ---------- Nobody but the shop approves ----------
select pg_temp.act_as('anon');
select throws_ok($$ select pg_temp.approve('paid') $$, '42501', null, 'a visitor cannot approve');
select pg_temp.act_as('authenticated', 1);
select throws_ok($$ select pg_temp.approve('paid') $$, '42501', null, 'the buyer cannot approve');
select pg_temp.act_as('authenticated', 2);
select pg_temp.act_as('authenticated', 3);
select throws_ok($$ select pg_temp.approve('paid') $$, '42501', null, 'another shop cannot approve');
select pg_temp.act_as('authenticated', 4);
select throws_ok($$ select pg_temp.approve('paid') $$, '42501', null, 'an admin cannot approve');
select pg_temp.act_as('authenticated', 5);
select throws_ok($$ select pg_temp.approve('paid') $$, '42501', null, 'nor a super admin');
select pg_temp.act_as('authenticated', 2);
select throws_ok($$ update public.orders set status = 'confirmed' where id = (select id from made where label = 'paid') $$, 'P0001', null, 'the shop cannot confirm it directly');
select throws_ok($$ update public.orders set status = 'shipped' where id = (select id from made where label = 'paid') $$, 'P0001', null, 'nor send it before the approval');
select throws_ok($$ update public.orders set approved_at = now() where id = (select id from made where label = 'paid') $$, 'P0001', null, 'nor write the approval');
reset role;
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', '', true);
update public.profiles set account_status = 'suspended' where id = 'af000000-0000-0000-0000-000000000002';
select pg_temp.act_as('authenticated', 2);
select throws_ok($$ select pg_temp.approve('paid') $$, null, null, 'a suspended owner cannot approve');
reset role;
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', '', true);
update public.profiles set account_status = 'active' where id = 'af000000-0000-0000-0000-000000000002';

-- ---------- The approval ----------
select pg_temp.act_as('authenticated', 2);
select throws_ok($$ select pg_temp.approve('unpaid') $$, 'The advance has not been paid yet', 'an order without its advance is refused');
select throws_ok($$ select public.approve_shop_order(gen_random_uuid()) $$, 'order_not_found', 'an unknown order is refused');
select lives_ok($$ select pg_temp.approve('paid') $$, 'the shop approves');
select throws_ok($$ select pg_temp.approve('paid') $$, 'order_not_waiting', 'only once');
select is((pg_temp.order_of('paid')).status::text, 'confirmed', 'the order is confirmed');
select isnt((pg_temp.order_of('paid')).approved_at, null, 'with the time');
select is(pg_temp.notices(1, 'order_confirmed'), 1, 'the buyer is told');
select is(pg_temp.notices(2, 'order_confirmed'), 0, 'the shop is not told what it just did');

-- ---------- The refusal ----------
select lives_ok($$ select public.cancel_shop_order((select id from made where label = 'refused'), 'Out of stock') $$, 'the shop refuses');
reset role;
select is((select refund_status::text from public.payments where order_id = (select id from made where label = 'refused')), 'requested', 'and the advance goes back');

-- ---------- After it ----------
select pg_temp.act_as('authenticated', 2);
select lives_ok($$ update public.orders set status = 'shipped' where id = (select id from made where label = 'paid') $$, 'the shop sends an approved order');

select * from finish();
rollback;
