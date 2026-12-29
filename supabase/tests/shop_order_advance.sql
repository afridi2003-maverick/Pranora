-- ============================================================
-- The advance of a shop order
-- ============================================================

begin;

select no_plan();

-- Users: 01 buyer, 02 owner of the shop, 03 somebody else
insert into auth.users (id)
  select ('ad000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('ad000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('ad100000-0000-0000-0000-000000000002', 'ad000000-0000-0000-0000-000000000002', 'pet_shop', 'Shop A', '+8801700000002', 'verified');
insert into public.products (id, provider_id, name_bn, name_en, category, price, stock, is_active) values
  ('ad200000-0000-0000-0000-000000000002', 'ad100000-0000-0000-0000-000000000002', 'ক', 'A food', 'food', 501, 100, true);

create temporary table made (label text primary key, id uuid, tran text);
grant all on made to authenticated, service_role;

create function pg_temp.act_as(p_role text, p_user text default null) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', coalesce(p_user, ''), true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

create function pg_temp.buy(p_label text, p_fee numeric) returns void language sql as $$
  insert into made (label, id)
  select p_label, (public.create_shop_order(
    p_provider_id => 'ad100000-0000-0000-0000-000000000002', p_shipping_address => 'House 1, Road 2',
    p_phone => '+8801711111111', p_delivery_fee => p_fee,
    p_items => '[{"product_id":"ad200000-0000-0000-0000-000000000002","quantity":1}]')->>'order_id')::uuid;
$$;

-- What the gateway says when it confirms a payment
create function pg_temp.gateway(p_label text, p_amount numeric) returns jsonb language sql as $$
  select public.verify_and_complete_payment((select tran from made where label = p_label), 'val-' || p_label,
    jsonb_build_object('amount', p_amount, 'currency', 'BDT'));
$$;

create function pg_temp.payment_of(p_label text) returns uuid language sql security definer as $$
  select p.id from public.payments p join made m on m.tran = p.gateway_tran_id where m.label = p_label;
$$;

create function pg_temp.order_of(p_label text) returns public.orders language sql security definer as $$
  select o.* from public.orders o join made m on m.id = o.id where m.label = p_label;
$$;

-- ---------- How much ----------
select pg_temp.act_as('authenticated', 'ad000000-0000-0000-0000-000000000001');
select pg_temp.buy('dhaka', 60);
select pg_temp.buy('outside', 120);
select pg_temp.buy('late', 60);
select pg_temp.buy('full', 60);
select is((pg_temp.order_of('dhaka')).advance_amount, 60.00, 'inside Dhaka the advance is the delivery fee');
select is((pg_temp.order_of('outside')).advance_amount, 311.00, 'outside it is half of the total, rounded up');

-- ---------- Nobody skips it ----------
select throws_ok($$ select public.start_order_advance((select id from made where label = 'dhaka'), null, 'bkash') $$, '42501', null, 'the internal function is closed');
select throws_ok($$ select public.init_guest_order_advance_payment((select id from made where label = 'dhaka'), gen_random_uuid(), 'bkash') $$, '42501', null, 'the guest function is only for the server');
select pg_temp.act_as('authenticated', 'ad000000-0000-0000-0000-000000000002');
select throws_ok($$ update public.orders set status = 'confirmed' where id = (select id from made where label = 'dhaka') $$, 'The advance has not been paid yet', 'the shop cannot confirm first');
select throws_ok($$ update public.orders set status = 'confirmed', payment_status = 'paid' where id = (select id from made where label = 'dhaka') $$, 'The advance has not been paid yet', 'also not by recording cash');
select throws_ok($$ update public.orders set advance_paid_at = now() where id = (select id from made where label = 'dhaka') $$, 'P0001', null, 'the shop cannot mark the advance as paid');
select pg_temp.act_as('authenticated', 'ad000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.init_order_advance_payment((select id from made where label = 'dhaka'), 'bkash') $$, 'Unauthorized to pay for this order', 'another person cannot pay for it');

-- ---------- Paying ----------
select pg_temp.act_as('authenticated', 'ad000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.init_order_advance_payment((select id from made where label = 'dhaka'), 'cash') $$, 'The advance is paid online', 'cash is not an advance');
update made set tran = public.init_order_advance_payment(id, 'bkash')->>'transactionId' where label in ('dhaka', 'late');
select pg_temp.act_as('service_role');
select throws_ok($$ select pg_temp.gateway('dhaka', 1) $$, 'P0001', null, 'a different amount is refused');
select lives_ok($$ select pg_temp.gateway('dhaka', 60) $$, 'the gateway confirms the advance');
select is((pg_temp.order_of('dhaka')).status::text, 'placed', 'the order still waits for an admin');
select is((pg_temp.order_of('dhaka')).payment_status::text, 'pending', 'the rest is still due');
select is((pg_temp.order_of('dhaka')).payment_method::text, 'cash', 'in cash');
select lives_ok($$ select pg_temp.gateway('dhaka', 60) $$, 'a repeated callback is harmless');
reset role;
select is((select count(*)::int from public.notifications where title_en like 'Payment received%'), 1, 'the buyer is told once');
select pg_temp.act_as('authenticated', 'ad000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.init_order_advance_payment((select id from made where label = 'dhaka'), 'bkash') $$, 'This order has no advance to pay', 'it is not paid twice');
select throws_ok($$ select public.init_order_online_payment((select id from made where label = 'dhaka'), 'bkash') $$, 'The advance is paid. The rest is due in cash', 'and the full price is not charged on top');

-- ---------- Paying everything online ----------
update made set tran = public.init_order_online_payment(id, 'bkash')->>'transactionId' where label = 'full';
select pg_temp.act_as('service_role');
select lives_ok($$ select pg_temp.gateway('full', 561) $$, 'the full price can be paid instead');
select is((pg_temp.order_of('full')).status::text, 'placed', 'and waits for an admin too');

-- ---------- What the shop earns and gives back ----------
reset role;
update public.orders set status = 'confirmed' where id = (select id from made where label = 'dhaka');
select pg_temp.act_as('authenticated', 'ad000000-0000-0000-0000-000000000002');
update public.orders set status = 'shipped' where id = (select id from made where label = 'dhaka');
update public.orders set status = 'delivered', payment_status = 'paid' where id = (select id from made where label = 'dhaka');
reset role;
select is((select sum(l.gross_amount) from public.provider_earnings_ledger l join public.payments p on p.id = l.payment_id
  where p.order_id = (select id from made where label = 'dhaka')), 60.00, 'only the advance is owed to the shop, the cash it already has');

-- ---------- Too late ----------
update public.orders set created_at = now() - interval '2 hours' where id in (select id from made where label in ('late', 'full'));
create temporary table stock_before as select stock from public.products where id = 'ad200000-0000-0000-0000-000000000002';
select is(public.cancel_unpaid_shop_orders(), 1, 'an order without its advance is cancelled after an hour');
select is((pg_temp.order_of('late')).status::text, 'cancelled', 'the late one');
select is((pg_temp.order_of('full')).status::text, 'placed', 'not the paid one');
select is((select stock from public.products where id = 'ad200000-0000-0000-0000-000000000002'), (select stock + 1 from stock_before), 'its product is back in stock');
select pg_temp.act_as('service_role');
select lives_ok($$ select pg_temp.gateway('late', 60) $$, 'money that arrives after that is recorded');
reset role;
select is((select refund_status::text from public.payments where gateway_tran_id = (select tran from made where label = 'late')), 'requested', 'and goes back to the buyer');
select is((pg_temp.order_of('late')).status::text, 'cancelled', 'the order stays cancelled');

-- ---------- A guest ----------
select pg_temp.act_as('service_role');
select throws_ok($$ select public.create_guest_shop_order('ad100000-0000-0000-0000-000000000002', 'House 1, Road 2', '01711111111', '[]', 60, gen_random_uuid()) $$, '42501', null, 'the server cannot leave the email address out');
insert into made (label, id)
select 'guest', (public.create_guest_order_with_email('a@example.com', 'ad100000-0000-0000-0000-000000000002', 'House 1, Road 2', '01711111111',
  '[{"product_id":"ad200000-0000-0000-0000-000000000002","quantity":1}]', 120, 'ad300000-0000-0000-0000-000000000001')->>'order_id')::uuid;
select throws_ok($$ select public.init_guest_order_advance_payment((select id from made where label = 'guest'), gen_random_uuid(), 'bkash') $$, 'Unauthorized to pay for this order', 'the reference must match');
update made set tran = public.init_guest_order_advance_payment(id, 'ad300000-0000-0000-0000-000000000001', 'bkash')->>'transactionId' where label = 'guest';
select lives_ok($$ select pg_temp.gateway('guest', 311) $$, 'a guest pays the advance');
select is((pg_temp.order_of('guest')).status::text, 'placed', 'and the order waits for an admin');
select pg_temp.act_as('authenticated', 'ad000000-0000-0000-0000-000000000003');
select is_empty($$ select id from public.payments $$, 'another person cannot read the payment');
select throws_ok($$ select public.request_payment_refund(pg_temp.payment_of('guest'), 'mine') $$, 'Unauthorized: Payment does not belong to caller', 'or ask for the money');

select * from finish();

rollback;
