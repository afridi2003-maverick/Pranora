-- supabase/tests/payments_sslcommerz.sql
-- Task: PAY-2 — Online payments: SSLCommerz (bKash, Nagad, Rocket, cards)
-- Owner: Afridi | Sprint: S7

begin;
select plan(15);

-- 1 customer, 2 clinic owner, 3 stranger. Their profiles come from the trigger on auth.users
insert into auth.users (id, email)
  select ('11111111-0002-0000-0000-00000000000' || n)::uuid, 'pay-0002-' || n || '@pranora.test' from generate_series(1, 3) n;
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('22222222-0002-0000-0000-000000000001', '11111111-0002-0000-0000-000000000002', 'vet_clinic', 'Payment Test Clinic', '+8801700000092', 'verified');
insert into public.provider_locations (id, provider_id, name_en, location) values
  ('66666666-0002-0000-0000-000000000001', '22222222-0002-0000-0000-000000000001', 'Branch', st_setsrid(st_makepoint(90.4, 23.8), 4326));
insert into public.provider_services (id, location_id, service_id, price) values
  ('33333333-0002-0000-0000-000000000001', '66666666-0002-0000-0000-000000000001', (select id from public.services where slug = 'clinic_visit'), 500);
insert into public.bookings (id, code, owner_id, location_id, provider_service_id, type, status, price, payment_method, payment_status)
  select ('44444444-0002-0000-0000-00000000000' || n)::uuid, 'PRN-PAY20' || n, '11111111-0002-0000-0000-000000000001',
         '66666666-0002-0000-0000-000000000001', '33333333-0002-0000-0000-000000000001', 'slot', 'pending', 500, 'cash', 'pending'
  from generate_series(1, 2) n;
create temp table _made (name text primary key, res jsonb);
grant all on _made to authenticated, service_role;

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

-- ---------- The customer starts a payment ----------
select pg_temp.act_as('11111111-0002-0000-0000-000000000001');
insert into _made values
  ('first', public.init_online_payment('44444444-0002-0000-0000-000000000001', 'bkash'::public.payment_method, 500.00, 'sslcommerz')),
  ('second', public.init_online_payment('44444444-0002-0000-0000-000000000002', 'card'::public.payment_method, 500.00));
select ok((select res ? 'transactionId' and res ? 'paymentId' and (res->>'amount')::numeric = 500 from _made where name = 'first'),
  'init_online_payment returns the transaction, the payment and the amount');
select results_eq(
  $$ select status::text, currency from public.payments where id = (select (res->>'paymentId')::uuid from _made where name = 'first') $$,
  $$ values ('pending', 'BDT') $$,
  'a new payment is pending, in BDT');
select throws_ok(
  $$ select public.init_online_payment('44444444-0002-0000-0000-000000000001', 'bkash'::public.payment_method, 1.00) $$,
  'Amount mismatch: expected 500.00, received 1.00',
  'the customer cannot choose the amount');
select throws_ok(
  $$ select public.verify_and_complete_payment((select res->>'transactionId' from _made where name = 'first'), 'VAL-1') $$,
  '42501', null, 'the customer cannot mark a payment as paid');
select throws_ok(
  $$ select public.cancel_or_fail_payment((select res->>'transactionId' from _made where name = 'first'), 'x') $$,
  '42501', null, 'the customer cannot mark a payment as failed');

-- ---------- Other people ----------
select pg_temp.act_as('11111111-0002-0000-0000-000000000003');
select throws_ok(
  $$ select public.init_online_payment('44444444-0002-0000-0000-000000000001', 'bkash'::public.payment_method, 500.00) $$,
  'Unauthorized: Booking does not belong to caller',
  'non-owner user cannot initiate payment for other users booking');
select is_empty($$ select 1 from public.payments $$, 'a stranger reads no payments');
set local role anon;
select throws_ok(
  $$ select public.init_online_payment('44444444-0002-0000-0000-000000000001', 'bkash'::public.payment_method, 500.00) $$,
  '42501', null, 'anon user cannot initiate payment');

-- ---------- The server confirms with the gateway ----------
select pg_temp.act_as('', 'service_role');
select throws_like(
  $$ select public.verify_and_complete_payment((select res->>'transactionId' from _made where name = 'first'), 'VAL-1',
       '{"amount": 5, "currency": "BDT"}') $$,
  'Payment does not match%',
  'a payment of another amount is refused');
select is(
  (select public.verify_and_complete_payment(res->>'transactionId', 'VAL-SSL-9999',
     '{"amount": 500, "currency": "BDT", "card_type": "bKash-MS", "bank_tran_id": "BK12345"}')->>'status' from _made where name = 'first'),
  'paid', 'verify_and_complete_payment marks payment as paid');
select results_eq(
  $$ select status::text, payment_status::text from public.bookings where id = '44444444-0002-0000-0000-000000000001' $$,
  $$ values ('confirmed', 'paid') $$,
  'the booking is confirmed and paid after a successful online payment');
select is(
  (select public.verify_and_complete_payment(res->>'transactionId', 'VAL-SSL-9999')->>'status' from _made where name = 'first'),
  'paid', 'verify_and_complete_payment is idempotent');
select throws_ok(
  $$ select public.cancel_or_fail_payment((select res->>'transactionId' from _made where name = 'first'), 'x') $$,
  'Cannot mark a paid payment as failed', 'a paid payment cannot be marked as failed');
select is(
  (select public.cancel_or_fail_payment(res->>'transactionId', 'Card declined by bank')->>'status' from _made where name = 'second'),
  'failed', 'cancel_or_fail_payment marks payment as failed');
select is(
  (select payment_status::text from public.bookings where id = '44444444-0002-0000-0000-000000000002'),
  'failed', 'the booking of a failed payment is not paid');

reset role;
select * from finish();
rollback;
