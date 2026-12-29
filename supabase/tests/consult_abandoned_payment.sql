-- ============================================================
-- An abandoned online payment stops blocking the vet; money that arrives late goes back once
-- ============================================================

begin;

select no_plan();

-- Users: 01 the vet, 02 the owner, 03 an admin
insert into auth.users (id)
  select ('b2000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('b2000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status)
  values ('b2000000-0000-0000-0000-000000000003', 'admin', 'verified');
insert into public.vets (id, user_id, full_name_en, bvc_reg_no, verification)
  values ('b2100000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'Dr Late', 'BVC-LATE-1', 'verified');

-- 1 fresh, 2 abandoned, 3 paid in time, 4 paid late while still waiting, 5 abandoned then started again,
-- 6 abandoned and cancelled by the owner
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at)
  select ('b2200000-0000-0000-0000-00000000000' || n)::uuid, 'b2000000-0000-0000-0000-000000000002',
         'b2100000-0000-0000-0000-000000000001', 'Not eating', 500, now() + interval '2 hours'
  from generate_series(1, 6) n;
insert into public.payments (consultation_id, user_id, amount, method, status, gateway, gateway_tran_id, created_at)
  select ('b2200000-0000-0000-0000-00000000000' || n)::uuid, 'b2000000-0000-0000-0000-000000000002',
         500, 'card', 'pending', 'sslcommerz', 'LATE-' || n,
         now() - case when n in (1, 3) then interval '29 minutes' else interval '31 minutes' end
  from generate_series(1, 6) n;

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.accept(n int) returns void language sql as $$
  select public.accept_consultation(('b2200000-0000-0000-0000-00000000000' || n)::uuid);
$$;
-- What the web server does once the gateway confirmed the money
create function pg_temp.money_arrives(n int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true),
          set_config('request.jwt.claim.sub', '', true),
          set_config('request.jwt.claim.role', 'service_role', true);
  perform public.verify_and_complete_payment('LATE-' || n, 'VAL-' || n, '{"amount":"500.00","currency":"BDT"}');
end;
$$;
create function pg_temp.consult(n int) returns text language sql as $$
  select status || ' ' || payment_status from public.online_consultations
  where id = ('b2200000-0000-0000-0000-00000000000' || n)::uuid;
$$;
create function pg_temp.payment(n int) returns text language sql as $$
  select concat_ws(' ', status, refund_status, refund_amount::int, refund_reason)
  from public.payments where gateway_tran_id = 'LATE-' || n;
$$;

-- ---------- Fresh ----------
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select throws_ok('select pg_temp.accept(1)', 'consult_payment_started', 'a payment of 29 minutes ago is still protected');
select ok((select online_payment_until > now() from public.online_consultations
  where id = 'b2200000-0000-0000-0000-000000000001'), 'and the vet can read until when');
select is((select count(*)::int from public.payments), 0, 'but not the payment itself');

-- ---------- Abandoned ----------
select ok((select online_payment_until <= now() from public.online_consultations
  where id = 'b2200000-0000-0000-0000-000000000002'), 'the hold of a payment of 31 minutes ago is over');
select lives_ok('select pg_temp.accept(2)', 'so the vet can accept');
reset role;
select is(pg_temp.consult(2), 'confirmed pending', 'the fee is owed to the vet');
select pg_temp.act_as('b2000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.init_consult_online_payment('b2200000-0000-0000-0000-000000000002', 'card') $$,
  'This consultation cannot be paid for', 'and no new online payment can start');

-- ---------- Started again ----------
select lives_ok($$ select public.init_consult_online_payment('b2200000-0000-0000-0000-000000000005', 'card') $$,
  'the owner can try to pay again');
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select throws_ok('select pg_temp.accept(5)', 'consult_payment_started', 'which protects the payment again');
reset role;
update public.payments set status = 'failed'
  where consultation_id = 'b2200000-0000-0000-0000-000000000005' and gateway_tran_id <> 'LATE-5';
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select lives_ok('select pg_temp.accept(5)', 'a payment that failed lets go at once');

-- ---------- Paid ----------
reset role;
select pg_temp.money_arrives(3);
select is(pg_temp.consult(3), 'confirmed paid', 'a payment in time confirms the consultation');
select is(pg_temp.payment(3), 'paid none', 'and is kept');
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select throws_ok('select pg_temp.accept(3)', 'consult_not_waiting', 'there is nothing left to accept');
reset role;
select pg_temp.money_arrives(4);
select is(pg_temp.consult(4), 'confirmed paid', 'late money still counts while nobody accepted');
select is(pg_temp.payment(4), 'paid none', 'and is not sent back');

-- ---------- Paid late, after the vet accepted ----------
select pg_temp.money_arrives(2);
select is(pg_temp.payment(2), 'paid requested 500 Paid online after the vet accepted', 'the money is recorded and goes back');
select is(pg_temp.consult(2), 'confirmed pending', 'the consultation stays, with the fee still owed to the vet');
select pg_temp.money_arrives(2);
select is((select count(*)::int from public.notifications
  where user_id = 'b2000000-0000-0000-0000-000000000002' and data ->> 'type' = 'consult_payment_returned'),
  1, 'the owner is told once, also when the gateway repeats itself');
select is((select count(*)::int from public.payments where consultation_id = 'b2200000-0000-0000-0000-000000000002'),
  1, 'and it is counted once');

select pg_temp.act_as('b2000000-0000-0000-0000-000000000003');
select lives_ok($$ select public.process_payment_refund(
  (select id from public.payments where gateway_tran_id = 'LATE-2'), 'approved') $$, 'an admin gives it back');
reset role;
select is(pg_temp.consult(2), 'confirmed pending', 'which does not cancel the visit');

-- ---------- Paid late, after the owner cancelled ----------
select pg_temp.act_as('b2000000-0000-0000-0000-000000000002');
select is(public.cancel_online_consultation('b2200000-0000-0000-0000-000000000006'), false, 'the owner cancels an unpaid one');
reset role;
select pg_temp.money_arrives(6);
select is(pg_temp.payment(6), 'paid requested 500 Payment received after cancellation', 'that money goes back too');
select is(pg_temp.consult(6), 'cancelled pending', 'and the consultation stays cancelled');

-- ---------- Nobody calls the trigger functions ----------
select ok(not has_function_privilege('authenticated', 'public.hold_consult_for_payment()', 'execute'), 'people cannot call the hold');
select ok(not has_function_privilege('anon', 'public.accept_consultation(uuid)', 'execute'), 'signed-out people cannot accept');

select * from finish();

rollback;
