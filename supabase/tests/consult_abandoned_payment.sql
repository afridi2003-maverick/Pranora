-- ============================================================
-- The fee is paid in advance: what the vet can do with it, where it goes, and when it goes back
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

-- The clinic the vet is paid through
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('b2400000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'vet_clinic', 'Late Clinic', '+8801700000000', 'verified');

-- 1 payment on its way, 2 abandoned, 3 accepted and finished, 4 declined, 5 cancelled by the owner,
-- 6 accepted under the old rule, with the fee still owed to the vet. Each at its own time.
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at)
  select ('b2200000-0000-0000-0000-00000000000' || n)::uuid, 'b2000000-0000-0000-0000-000000000002',
         'b2100000-0000-0000-0000-000000000001', 'Not eating', 500, now() + interval '2 hours' + n * interval '1 minute'
  from generate_series(1, 6) n;
insert into public.payments (consultation_id, user_id, amount, method, status, gateway, gateway_tran_id, created_at)
  select ('b2200000-0000-0000-0000-00000000000' || n)::uuid, 'b2000000-0000-0000-0000-000000000002',
         500, 'card', 'pending', 'sslcommerz', 'LATE-' || n,
         now() - case when n = 1 then interval '29 minutes' else interval '31 minutes' end
  from generate_series(1, 6) n;

update public.online_consultations set created_at = now() - interval '31 minutes'
  where id::text like 'b2200000-%';
update public.online_consultations set status = 'confirmed' where id = 'b2200000-0000-0000-0000-000000000006';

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

create function pg_temp.heard(p_type text, p_user int) returns int language sql as $$
  select count(*)::int from public.notifications
  where user_id = ('b2000000-0000-0000-0000-00000000000' || p_user)::uuid and data ->> 'type' = p_type;
$$;
create function pg_temp.hold_over(n int) returns boolean language sql as $$
  select public.consult_hold_over(c) from public.online_consultations c
  where id = ('b2200000-0000-0000-0000-00000000000' || n)::uuid;
$$;
create function pg_temp.earnings() returns jsonb language sql as $$
  select public.get_provider_earnings_summary('b2400000-0000-0000-0000-000000000001');
$$;

-- ---------- Not paid ----------
select is(pg_temp.heard('consult_requested', 1), 0, 'the vet hears nothing of unpaid requests');
select ok(not pg_temp.hold_over(1), 'a payment of 29 minutes ago still keeps the time');
select ok(pg_temp.hold_over(2), 'one of 31 minutes ago does not');
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select throws_ok('select pg_temp.accept(1)', 'consult_not_paid', 'the vet cannot accept before the money is there');
select throws_ok('select pg_temp.accept(2)', 'consult_not_paid', 'also when the payment was abandoned');
select throws_ok($$ select public.decline_consultation('b2200000-0000-0000-0000-000000000002') $$,
  'consult_not_paid', 'and has nothing to decline');

-- ---------- Paid and accepted ----------
reset role;
select pg_temp.money_arrives(3);
select is(pg_temp.consult(3), 'pending_payment paid', 'the money alone confirms nothing');
select is(pg_temp.heard('consult_requested', 1), 1, 'now the vet hears of it');
select pg_temp.money_arrives(3);
select is(pg_temp.heard('consult_requested', 1), 1, 'once, also when the gateway repeats itself');
select ok(not pg_temp.hold_over(3), 'a paid request keeps its time');
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select is((pg_temp.earnings() ->> 'heldEarnings')::numeric, 0::numeric, 'nothing is held before the vet accepts');
select lives_ok('select pg_temp.accept(3)', 'the vet accepts');
select is((pg_temp.earnings() ->> 'heldEarnings')::numeric, 475::numeric, 'the fee less 5% shows as held');
select is((pg_temp.earnings() ->> 'availableBalance')::numeric, 0::numeric, 'and cannot be withdrawn yet');
reset role;
update public.online_consultations set status = 'completed' where id = 'b2200000-0000-0000-0000-000000000003';
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select is((pg_temp.earnings() ->> 'heldEarnings')::numeric, 0::numeric, 'after the visit nothing is held');
select is((pg_temp.earnings() ->> 'availableBalance')::numeric, 475::numeric, 'and the vet can withdraw it');

-- ---------- Declined ----------
reset role;
select pg_temp.money_arrives(4);
select pg_temp.act_as('b2000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.decline_consultation('b2200000-0000-0000-0000-000000000004') $$, 'the vet declines');
reset role;
select is(pg_temp.consult(4), 'cancelled paid', 'the request is closed');
select is(pg_temp.payment(4), 'paid requested 500 The vet declined the request', 'and the fee goes back');
select pg_temp.act_as('b2000000-0000-0000-0000-000000000003');
select lives_ok($$ select public.process_payment_refund(
  (select id from public.payments where gateway_tran_id = 'LATE-4'), 'approved') $$, 'an admin gives it back');
reset role;
select is(pg_temp.consult(4), 'cancelled refunded', 'and the consultation says so');

-- ---------- Taken back by the owner before the answer ----------
select pg_temp.money_arrives(5);
select pg_temp.act_as('b2000000-0000-0000-0000-000000000002');
select is(public.cancel_online_consultation('b2200000-0000-0000-0000-000000000005'), true, 'the owner asks for the fee back');
reset role;
select is(pg_temp.heard('consult_cancelled', 1), 1, 'the vet, who knew of it, is told');

-- ---------- The time of an abandoned request ----------
update public.vets set online_consult = true, consultation_fee = 500 where id = 'b2100000-0000-0000-0000-000000000001';
insert into public.online_consult_hours (vet_id, weekday, start_time, end_time, slot_minutes)
  select 'b2100000-0000-0000-0000-000000000001', d, '19:00', '20:00', 20 from generate_series(0, 6) d;
update public.online_consultations
  set scheduled_at = ((now() at time zone 'Asia/Dhaka')::date + 2 + time '19:00') at time zone 'Asia/Dhaka'
  where id = 'b2200000-0000-0000-0000-000000000002';
select pg_temp.act_as('b2000000-0000-0000-0000-000000000003');
select lives_ok($$ select public.create_online_consultation('b2100000-0000-0000-0000-000000000001', null, 'video', 'Weak', 500,
  ((now() at time zone 'Asia/Dhaka')::date + 2 + time '19:00') at time zone 'Asia/Dhaka') $$, 'someone else gets it');
select throws_ok($$ select public.create_online_consultation('b2100000-0000-0000-0000-000000000001', null, 'video', 'Weak', 500,
  ((now() at time zone 'Asia/Dhaka')::date + 2 + time '19:00') at time zone 'Asia/Dhaka') $$,
  'consult_time_unavailable', 'and keeps it while they pay');
reset role;
select is(pg_temp.consult(2), 'cancelled pending', 'the abandoned request is closed');
select pg_temp.money_arrives(2);
select is(pg_temp.payment(2), 'paid requested 500 Payment received after cancellation', 'money that still arrives goes back');
select is(pg_temp.consult(2), 'cancelled pending', 'and does not open it again');

-- ---------- Accepted under the old rule ----------
select pg_temp.money_arrives(6);
select is(pg_temp.payment(6), 'paid requested 500 Paid online after the vet accepted', 'the fee was owed to the vet directly');
select is(pg_temp.consult(6), 'confirmed pending', 'and the visit stays as it was');

-- ---------- Nobody calls the trigger functions ----------
select ok(not has_function_privilege('authenticated', 'public.hold_consult_for_payment()', 'execute'), 'people cannot call the hold');
select ok(not has_function_privilege('anon', 'public.accept_consultation(uuid)', 'execute'), 'signed-out people cannot accept');

select ok(not has_function_privilege('authenticated', 'public.consult_hold_over(public.online_consultations)', 'execute'), 'nor the check of a hold');

select * from finish();

rollback;
