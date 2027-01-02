-- supabase/tests/payments_payouts.sql
-- Task: PAY-4 — Provider payouts & earnings ledger
-- Owner: Afridi | Sprint: S8

begin;
select plan(29);

-- 1 clinic owner, 2 stranger, 3 admin. Their profiles come from the trigger on auth.users
insert into auth.users (id, email)
  select ('11111111-0004-0000-0000-00000000000' || n)::uuid, 'pay-0004-' || n || '@pranora.test' from generate_series(1, 3) n;
insert into public.user_roles (user_id, role, status) values ('11111111-0004-0000-0000-000000000003', 'admin', 'verified');
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('22222222-0004-0000-0000-000000000001', '11111111-0004-0000-0000-000000000001', 'vet_clinic', 'Payout Test Clinic', '+8801700000097', 'verified');
insert into public.provider_earnings_ledger (provider_id, gross_amount, platform_fee, net_amount, is_settled) values
  ('22222222-0004-0000-0000-000000000001', 1000.00, 100.00, 900.00, false);

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

-- ---------- The clinic's owner ----------
select pg_temp.act_as('11111111-0004-0000-0000-000000000001');
select ok(
  (select (s->>'grossEarnings')::numeric = 1000 and (s->>'platformCommission')::numeric = 100 and (s->>'availableBalance')::numeric = 900
   from public.get_provider_earnings_summary('22222222-0004-0000-0000-000000000001') s),
  'get_provider_earnings_summary adds up what the ledger recorded');
select throws_ok(
  $$ select public.request_provider_payout('22222222-0004-0000-0000-000000000001', 200.00, 'bkash', '{"accountNumber": "01700000000"}') $$,
  'Minimum withdrawal amount is 500 BDT', 'withdrawal under 500 BDT is rejected');
select lives_ok(
  $$ select public.request_provider_payout('22222222-0004-0000-0000-000000000001', 500.00, 'bkash', '{"accountNumber": "01700000000"}', 'Weekly withdrawal') $$,
  'request_provider_payout succeeds for provider owner');
select is(
  (select status from public.provider_payouts where provider_id = '22222222-0004-0000-0000-000000000001'),
  'pending', 'Payout is created in pending status');
select throws_like(
  $$ select public.request_provider_payout('22222222-0004-0000-0000-000000000001', 500.00, 'bkash', '{"accountNumber": "01700000000"}') $$,
  'Insufficient balance%', 'money already asked for cannot be asked for twice');
select throws_ok(
  $$ select public.process_provider_payout((select id from public.provider_payouts limit 1), 'completed', 'REF-12345') $$,
  'Unauthorized: Only administrators can process provider payouts', 'the owner cannot approve their own payout');

select throws_ok(
  $$ insert into public.provider_payouts (provider_id, amount, net_amount, status, payout_method, requested_by)
     values ('22222222-0004-0000-0000-000000000001', 999999, 999999, 'pending', 'bkash', '11111111-0004-0000-0000-000000000001') $$,
  '42501', null, 'the owner cannot add a payout past the balance check');

-- ---------- A stranger ----------
select pg_temp.act_as('11111111-0004-0000-0000-000000000002');
select throws_ok(
  $$ select public.request_provider_payout('22222222-0004-0000-0000-000000000001', 500.00, 'bkash', '{"accountNumber": "01700000000"}') $$,
  'Unauthorized: Only provider owner can request payout', 'non-owner cannot request payout');
select throws_like(
  $$ select public.get_provider_earnings_summary('22222222-0004-0000-0000-000000000001') $$,
  'Unauthorized%', 'a stranger cannot read the earnings');

-- ---------- An admin ----------
select pg_temp.act_as('11111111-0004-0000-0000-000000000003');
select lives_ok(
  $$ select public.process_provider_payout(
       (select id from public.provider_payouts where provider_id = '22222222-0004-0000-0000-000000000001'), 'completed', 'BK-DISBURSE-9921') $$,
  'admin successfully completes payout');
select is(
  ((public.get_provider_earnings_summary('22222222-0004-0000-0000-000000000001'))->>'availableBalance')::numeric,
  400.00, 'the balance goes down by the payout');

-- ---------- From the sale to the money, step by step ----------
reset role;
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('22222222-0004-0000-0000-000000000002', '11111111-0004-0000-0000-000000000001', 'pet_shop', 'Payout Test Shop', '+8801700000098', 'verified');
insert into public.orders (id, code, owner_id, provider_id, shipping_address, phone, status, subtotal, delivery_fee, total, payment_method, payment_status) values
  ('33333333-0004-0000-0000-000000000001', 'PAYOUT-1', '11111111-0004-0000-0000-000000000002', '22222222-0004-0000-0000-000000000002', 'x', '01000000000', 'shipped', 1940, 60, 2000, 'bkash', 'paid');
insert into public.payments (order_id, user_id, amount, method, status, gateway_tran_id) values
  ('33333333-0004-0000-0000-000000000001', '11111111-0004-0000-0000-000000000002', 2000, 'bkash', 'paid', 'PAYOUT-TRAN-1');
update public.orders set status = 'delivered' where id = '33333333-0004-0000-0000-000000000001';

create function pg_temp.balances() returns text language sql as $$
  select concat_ws(' ', (s->>'availableBalance')::numeric::int, (s->>'pendingPayout')::numeric::int, (s->>'paidOut')::numeric::int)
  from public.get_provider_earnings_summary('22222222-0004-0000-0000-000000000002') s
$$;
create function pg_temp.owed() returns int language sql as $$
  select (a->>'balance')::numeric::int from jsonb_array_elements(public.get_platform_accounts('shop', 100)->'accounts') a
  where a->>'id' = '22222222-0004-0000-0000-000000000002'
$$;
create function pg_temp.due() returns uuid language sql as $$
  select id from public.provider_payouts where provider_id = '22222222-0004-0000-0000-000000000002' and status in ('pending', 'processing')
$$;
create function pg_temp.ask(p_amount numeric) returns jsonb language sql as $$
  select public.request_provider_payout('22222222-0004-0000-0000-000000000002', p_amount, 'bkash', '{"accountNumber": "01700000000"}')
$$;

select pg_temp.act_as('11111111-0004-0000-0000-000000000001');
select is(pg_temp.balances(), '1900 0 0', 'a sale of 2000 leaves the shop 1900 to withdraw');
select lives_ok($$ select pg_temp.ask(900) $$, 'the shop asks for 900');
select is(pg_temp.balances(), '1000 900 0', 'the 900 is waiting and cannot be asked for again');

select pg_temp.act_as('11111111-0004-0000-0000-000000000003');
select is(pg_temp.owed(), 1900, 'the admin still owes all 1900');
select lives_ok($$ select public.process_provider_payout(pg_temp.due(), 'processing') $$, 'the admin accepts the request');
select is(
  pg_temp.balances() || (select ' ' || status from public.provider_payouts where id = pg_temp.due()),
  '1000 900 0 processing', 'an accepted request still holds the 900, and nothing is paid out yet');
select lives_ok($$ select public.process_provider_payout(pg_temp.due(), 'completed', 'TRX-1') $$, 'the admin sends the 900');
select is(pg_temp.owed() || ' ' || pg_temp.balances(), '1000 1000 0 900', 'the 900 is paid out and no longer owed');
select throws_like(
  $$ select public.process_provider_payout((select id from public.provider_payouts where transaction_reference = 'TRX-1'), 'completed', 'TRX-2') $$,
  '%already finalized%', 'the same payout cannot be sent twice');

select pg_temp.act_as('11111111-0004-0000-0000-000000000001');
select pg_temp.ask(1000);
select pg_temp.act_as('11111111-0004-0000-0000-000000000003');
select lives_ok($$ select public.process_provider_payout(pg_temp.due(), 'rejected', null, 'Wrong number') $$, 'the admin refuses a request');
select is(pg_temp.balances(), '1000 0 900', 'refused money can be asked for again');

-- ---------- The owner's own view, and a doctor paid online ----------
select pg_temp.act_as('11111111-0004-0000-0000-000000000001');
select is(pg_temp.balances(), '1000 0 900', 'the shop owner reads the same figures as the admin');
select is(
  (select status || ' ' || transaction_reference from public.provider_payouts
   where provider_id = '22222222-0004-0000-0000-000000000002' and net_amount = 900),
  'completed TRX-1', 'and sees the payout as sent, with its transaction number');
reset role;
insert into public.vets (id, user_id, full_name_en, verification) values
  ('44444444-0004-0000-0000-000000000001', '11111111-0004-0000-0000-000000000002', 'Payout Test Vet', 'verified');
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at, status, payment_status) values
  ('55555555-0004-0000-0000-000000000001', '11111111-0004-0000-0000-000000000001',
   (select id from public.vets where user_id = '11111111-0004-0000-0000-000000000002'), 'x', 1000, now(), 'confirmed', 'paid');
insert into public.payments (consultation_id, user_id, amount, method, status, gateway_tran_id) values
  ('55555555-0004-0000-0000-000000000001', '11111111-0004-0000-0000-000000000001', 1000, 'bkash', 'paid', 'PAYOUT-TRAN-2');
insert into public.providers (id, owner_user_id, type, name_en, phone, verification)
  select '22222222-0004-0000-0000-000000000003', '11111111-0004-0000-0000-000000000002', 'vet_clinic', 'Payout Test Doctor', '+8801700000096', 'verified'
  where not exists (select 1 from public.providers where owner_user_id = '11111111-0004-0000-0000-000000000002');
update public.online_consultations set status = 'completed' where id = '55555555-0004-0000-0000-000000000001';
create function pg_temp.doctor() returns uuid language sql as $$
  select id from public.providers where owner_user_id = '11111111-0004-0000-0000-000000000002'
$$;
create function pg_temp.doctor_balances() returns text language sql as $$
  select concat_ws(' ', (s->>'availableBalance')::numeric::int, (s->>'pendingPayout')::numeric::int, (s->>'paidOut')::numeric::int)
  from public.get_provider_earnings_summary(pg_temp.doctor()) s
$$;
select pg_temp.act_as('11111111-0004-0000-0000-000000000002');
select is(pg_temp.doctor_balances(), '950 0 0', 'a consultation of 1000 leaves the doctor 950');
select public.request_provider_payout(pg_temp.doctor(), 950, 'bkash', '{"accountNumber": "01700000000"}');
select pg_temp.act_as('11111111-0004-0000-0000-000000000003');
select lives_ok(
  $$ select public.process_provider_payout((select id from public.provider_payouts where provider_id = pg_temp.doctor()), 'completed', 'TRX-DOC') $$,
  'the admin sends it');
select pg_temp.act_as('11111111-0004-0000-0000-000000000002');
select is(
  pg_temp.doctor_balances() || (select ' ' || status || ' ' || transaction_reference from public.provider_payouts where provider_id = pg_temp.doctor()),
  '0 0 950 completed TRX-DOC', 'the doctor sees the 950 as received');

-- The balance shrinks while a request is waiting
select pg_temp.act_as('11111111-0004-0000-0000-000000000001');
select pg_temp.ask(1000);
reset role;
insert into public.provider_earnings_ledger (provider_id, gross_amount, platform_fee, net_amount) values
  ('22222222-0004-0000-0000-000000000002', 0, 100, -100);
select pg_temp.act_as('11111111-0004-0000-0000-000000000003');
select throws_ok($$ select public.process_provider_payout(pg_temp.due(), 'completed', 'TRX-3') $$, 'insufficient_balance', 'more than is left cannot be sent');
select isnt(pg_temp.due(), null, 'and the request is still waiting');

reset role;
select * from finish();
rollback;
