-- supabase/tests/payments_payouts.sql
-- Task: PAY-4 — Provider payouts & earnings ledger
-- Owner: Afridi | Sprint: S8

begin;
select plan(10);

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
  'get_provider_earnings_summary calculates 10% fee and 90% net available balance');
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

reset role;
select * from finish();
rollback;
