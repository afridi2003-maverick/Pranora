-- The accounts page of the super admin, and the 5% fee behind it

begin;
select plan(23);

-- 1 shop owner, 2 clinic owner, 3 admin, 4 super admin
insert into auth.users (id, email)
  select ('11111111-0a0c-0000-0000-00000000000' || n)::uuid, 'accounts-' || n || '@pranora.test' from generate_series(1, 4) n;
insert into public.user_roles (user_id, role, status) values
  ('11111111-0a0c-0000-0000-000000000003', 'admin', 'verified'),
  ('11111111-0a0c-0000-0000-000000000004', 'superadmin', 'verified');
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('22222222-0a0c-0000-0000-000000000001', '11111111-0a0c-0000-0000-000000000001', 'pet_shop', 'Accounts Test Shop', '01000000000', 'verified'),
  ('22222222-0a0c-0000-0000-000000000002', '11111111-0a0c-0000-0000-000000000002', 'vet_clinic', 'Accounts Test Clinic', '01000000000', 'verified');
-- One order paid online, one in cash, and one that is not finished
insert into public.orders (id, code, owner_id, provider_id, shipping_address, phone, status, subtotal, delivery_fee, total, payment_method, payment_status) values
  ('33333333-0a0c-0000-0000-000000000001', 'ACC-1', '11111111-0a0c-0000-0000-000000000002', '22222222-0a0c-0000-0000-000000000001', 'x', '01000000000', 'delivered', 940, 60, 1000, 'bkash', 'paid'),
  ('33333333-0a0c-0000-0000-000000000002', 'ACC-2', '11111111-0a0c-0000-0000-000000000002', '22222222-0a0c-0000-0000-000000000001', 'x', '01000000000', 'delivered', 440, 60, 500, 'cash', 'paid'),
  ('33333333-0a0c-0000-0000-000000000003', 'ACC-3', '11111111-0a0c-0000-0000-000000000002', '22222222-0a0c-0000-0000-000000000001', 'x', '01000000000', 'placed', 640, 60, 700, 'cash', 'pending');
insert into public.products (id, provider_id, name_bn, name_en, category, price) values
  ('66666666-0a0c-0000-0000-000000000001', '22222222-0a0c-0000-0000-000000000001', 'x', 'Test food', 'food', 470);
insert into public.order_items (order_id, product_id, quantity, unit_price) values
  ('33333333-0a0c-0000-0000-000000000001', '66666666-0a0c-0000-0000-000000000001', 2, 470);
insert into public.payments (order_id, user_id, amount, method, status, gateway_tran_id) values
  ('33333333-0a0c-0000-0000-000000000001', '11111111-0a0c-0000-0000-000000000002', 1000, 'bkash', 'paid', 'ACC-TRAN-1');
insert into public.vets (id, user_id, full_name_en, verification) values
  ('44444444-0a0c-0000-0000-000000000001', '11111111-0a0c-0000-0000-000000000002', 'Accounts Test Vet', 'verified');
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at, status, payment_status) values
  ('55555555-0a0c-0000-0000-000000000001', '11111111-0a0c-0000-0000-000000000001',
   (select id from public.vets where user_id = '11111111-0a0c-0000-0000-000000000002'), 'x', 600, now(), 'confirmed', 'paid');
insert into public.payments (consultation_id, user_id, amount, method, status, gateway_tran_id) values
  ('55555555-0a0c-0000-0000-000000000001', '11111111-0a0c-0000-0000-000000000001', 600, 'bkash', 'paid', 'ACC-TRAN-2');
-- The triggers record the earnings when the work is finished
update public.orders set status = 'shipped' where id = '33333333-0a0c-0000-0000-000000000001';
update public.orders set status = 'delivered' where id = '33333333-0a0c-0000-0000-000000000001';
update public.online_consultations set status = 'completed' where id = '55555555-0a0c-0000-0000-000000000001';
insert into public.provider_payouts (provider_id, amount, net_amount, status, payout_method) values
  ('22222222-0a0c-0000-0000-000000000001', 200, 200, 'completed', 'bkash'),
  ('22222222-0a0c-0000-0000-000000000001', 300, 300, 'pending', 'bkash'),
  ('22222222-0a0c-0000-0000-000000000001', 50, 50, 'rejected', 'bkash');

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;
create function pg_temp.account(p_kind text, p_id text) returns jsonb language sql as $$
  select a from jsonb_array_elements(public.get_platform_accounts(p_kind, 100) -> 'accounts') a where a ->> 'id' = p_id;
$$;

select pg_temp.act_as('', 'anon');
select throws_ok($$ select public.get_platform_accounts() $$, '42501', null, 'a visitor cannot read the accounts');
select pg_temp.act_as('11111111-0a0c-0000-0000-000000000001');
select throws_ok($$ select public.get_platform_accounts() $$, '42501', 'only_superadmin', 'a shop owner cannot');
select pg_temp.act_as('11111111-0a0c-0000-0000-000000000003');
select throws_ok($$ select public.get_platform_accounts() $$, '42501', 'only_superadmin', 'an admin cannot');
select throws_ok($$ select public.get_platform_account_sales('22222222-0a0c-0000-0000-000000000001') $$, '42501', 'only_superadmin', 'an admin cannot read the lines either');

select pg_temp.act_as('11111111-0a0c-0000-0000-000000000004');
select is(
  pg_temp.account('shop', '22222222-0a0c-0000-0000-000000000001') - 'id' - 'name_bn' - 'name_en' - 'type',
  '{"sold": 1000.00, "online": 1000.00, "cash": 0.00, "fee": 50.00, "paid_out": 200.00, "balance": 750.00}'::jsonb,
  'the shop: online money only, and a payout that is asked for but not sent is still owed');
select is(
  (pg_temp.account('all', '22222222-0a0c-0000-0000-000000000001') ->> 'balance')::numeric - 300,
  (public.get_provider_earnings_summary('22222222-0a0c-0000-0000-000000000001') ->> 'availableBalance')::numeric,
  'the balance is what the shop can withdraw, plus the 300 it already asked for');
select is(
  (select sum((l ->> 'amount')::numeric) from jsonb_array_elements(public.get_platform_account_sales('22222222-0a0c-0000-0000-000000000001') -> 'sales') l),
  1000.00, 'the lines of the shop add up to its total, without the cash order');
select is(
  (select (l -> 'items' -> 0 ->> 'name_en') || ' ' || (l -> 'items' -> 0 ->> 'quantity') || ' ' || (l ->> 'online') || ' ' || (l ->> 'fee')
   from jsonb_array_elements(public.get_platform_account_sales('22222222-0a0c-0000-0000-000000000001') -> 'sales') l where l ->> 'code' = 'ACC-1'),
  'Test food 2 1000.00 50.00', 'an order line names its products, the money online and the fee');
select is(
  public.get_platform_account_sales('22222222-0a0c-0000-0000-000000000002') -> 'sales' -> 0 ->> 'kind',
  'consultation', 'a consultation is a line of the clinic');
select ok(public.get_platform_account_sales('22222222-0a0c-0000-0000-000000000001')::text not like '%01000000000%', 'no phone number in the lines');
select is(pg_temp.account('clinic', '22222222-0a0c-0000-0000-000000000001'), null, 'a shop is not among the clinics');
select is(
  pg_temp.account('clinic', '22222222-0a0c-0000-0000-000000000002') - 'id' - 'name_bn' - 'name_en' - 'type',
  '{"sold": 600, "online": 600.00, "cash": 0.00, "fee": 30.00, "paid_out": 0, "balance": 570.00}'::jsonb,
  'the doctor earns an online consultation, less 5%');
select is(
  (public.get_provider_earnings_summary('22222222-0a0c-0000-0000-000000000002') ->> 'commissionRate')::numeric, 0.05,
  'the provider is told the fee is 5%');
select throws_ok($$ select public.platform_fee_rate() $$, '42501', null, 'the helper functions are not open to the app');
reset role;
-- A visit of 1000 paid in cash, and a consultation of 400 the vet was paid for directly
insert into public.provider_locations (id, provider_id, location) values
  ('77777777-0a0c-0000-0000-000000000001', '22222222-0a0c-0000-0000-000000000002', st_setsrid(st_makepoint(90.4, 23.8), 4326)::geography);
insert into public.provider_services (id, location_id, service_id, price)
  select '88888888-0a0c-0000-0000-000000000001', '77777777-0a0c-0000-0000-000000000001', id, 1000 from public.services limit 1;
insert into public.bookings (id, code, owner_id, location_id, provider_service_id, type, status, starts_at, price, payment_method) values
  ('99999999-0a0c-0000-0000-000000000001', 'ACC-BK-1', '11111111-0a0c-0000-0000-000000000001', '77777777-0a0c-0000-0000-000000000001', '88888888-0a0c-0000-0000-000000000001', 'slot', 'completed', now(), 1000, 'cash');
select is((select count(*) from public.provider_earnings_ledger where booking_id = '99999999-0a0c-0000-0000-000000000001'), 0::bigint, 'an unpaid visit has no commission yet');
update public.bookings set payment_status = 'paid' where id = '99999999-0a0c-0000-0000-000000000001';
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at, status, payment_status) values
  ('55555555-0a0c-0000-0000-000000000002', '11111111-0a0c-0000-0000-000000000001', '44444444-0a0c-0000-0000-000000000001', 'x', 400, now(), 'confirmed', 'pending');
update public.online_consultations set status = 'completed' where id = '55555555-0a0c-0000-0000-000000000002';
select pg_temp.act_as('11111111-0a0c-0000-0000-000000000004');
select is(
  pg_temp.account('clinic', '22222222-0a0c-0000-0000-000000000002') - 'id' - 'name_bn' - 'name_en' - 'type',
  '{"sold": 2000.00, "online": 600.00, "cash": 1400.00, "fee": 100.00, "paid_out": 0, "balance": 500.00}'::jsonb,
  'the clinic pays 5% of its whole fee, cash included');
select is(
  (select sum((l ->> 'fee')::numeric) from jsonb_array_elements(public.get_platform_account_sales('22222222-0a0c-0000-0000-000000000002') -> 'sales') l),
  100.00, 'its lines add up to the same commission');
select is(
  (public.get_provider_earnings_summary('22222222-0a0c-0000-0000-000000000002') ->> 'availableBalance')::numeric, 500.00,
  'the clinic can withdraw only what is left after it');
reset role;
update public.online_consultations set status = 'confirmed' where id = '55555555-0a0c-0000-0000-000000000001';
update public.online_consultations set status = 'completed' where id = '55555555-0a0c-0000-0000-000000000001';
select is((select count(*) from public.provider_earnings_ledger where provider_id = '22222222-0a0c-0000-0000-000000000002'), 3::bigint,
  'finishing twice earns once');
update public.online_consultations set payment_status = 'refunded' where id = '55555555-0a0c-0000-0000-000000000001';
select is((select count(*) from public.provider_earnings_ledger where provider_id = '22222222-0a0c-0000-0000-000000000002'), 2::bigint,
  'a refund takes the earning back');
select pg_temp.act_as('11111111-0a0c-0000-0000-000000000004');
select is(
  (pg_temp.account('clinic', '22222222-0a0c-0000-0000-000000000002') ->> 'balance')::numeric, -70.00,
  'with cash only, the clinic owes the platform');
select is(jsonb_array_length(public.get_platform_accounts('all', 1) -> 'accounts'), 1, 'the list keeps to the page size');
select throws_ok($$ select public.get_platform_accounts('x') $$, '22023', 'invalid_kind', 'an unknown kind is refused');

select * from finish();
rollback;
