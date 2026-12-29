-- ============================================================
-- The vet accepts an online consultation
-- ============================================================

begin;

select no_plan();

-- Users: 01 the vet, 02 another vet, 03 the owner, 04 a stranger
insert into auth.users (id)
  select ('b1000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('b1000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.vets (id, user_id, full_name_en, bvc_reg_no, verification) values
  ('b1100000-0000-0000-0000-000000000001', 'b1000000-0000-0000-0000-000000000001', 'Dr One', 'BVC-ACC-1', 'verified'),
  ('b1100000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000002', 'Dr Two', 'BVC-ACC-2', 'verified');

-- 1 waits, 2 is long past, 3 has a payment on its way, 4 had a failed payment, 5 for the blocked vet
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at)
  select ('b1200000-0000-0000-0000-00000000000' || n)::uuid, 'b1000000-0000-0000-0000-000000000003',
         'b1100000-0000-0000-0000-000000000001', 'Not eating', 500,
         case when n = 2 then now() - interval '31 minutes' else now() + interval '5 minutes' end
  from generate_series(1, 5) n;
insert into public.payments (consultation_id, user_id, amount, method, status, gateway, gateway_tran_id) values
  ('b1200000-0000-0000-0000-000000000003', 'b1000000-0000-0000-0000-000000000003', 500, 'card', 'pending', 'sslcommerz', 'ACC-3'),
  ('b1200000-0000-0000-0000-000000000004', 'b1000000-0000-0000-0000-000000000003', 500, 'card', 'failed', 'sslcommerz', 'ACC-4');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.accept(n int) returns void language sql as $$
  select public.accept_consultation(('b1200000-0000-0000-0000-00000000000' || n)::uuid);
$$;

select is((select count(*)::int from public.notifications
  where user_id = 'b1000000-0000-0000-0000-000000000001' and data ->> 'type' = 'consult_requested'),
  5, 'the vet hears of each request');

-- ---------- People who may not ----------
select pg_temp.act_as('b1000000-0000-0000-0000-000000000002');
select throws_ok('select pg_temp.accept(1)', '42501', 'consult_not_found', 'another vet cannot accept');
select pg_temp.act_as('b1000000-0000-0000-0000-000000000003');
select throws_ok('select pg_temp.accept(1)', '42501', 'consult_not_found', 'the owner cannot accept');
select pg_temp.act_as('b1000000-0000-0000-0000-000000000004');
select throws_ok('select pg_temp.accept(1)', '42501', 'consult_not_found', 'a stranger cannot accept');

reset role;
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
select throws_ok('select pg_temp.accept(1)', '42501', 'Authentication required', 'nobody accepts without an account');
set local role anon;
select throws_ok('select public.accept_consultation(''b1200000-0000-0000-0000-000000000001'')', '42501', null, 'a signed-out person cannot call it');
reset role;

-- ---------- The vet ----------
select pg_temp.act_as('b1000000-0000-0000-0000-000000000001');
select lives_ok('select pg_temp.accept(1)', 'the vet accepts');
select throws_ok('select pg_temp.accept(1)', 'consult_not_waiting', 'it cannot be accepted twice');
select throws_ok('select pg_temp.accept(2)', 'consult_time_passed', 'a past one cannot be accepted');
select throws_ok('select pg_temp.accept(3)', 'consult_payment_started', 'one that is being paid for cannot be accepted');
select lives_ok('select pg_temp.accept(4)', 'a failed payment does not stand in the way');

reset role;
select results_eq($$ select status, payment_status from public.online_consultations
  where id = 'b1200000-0000-0000-0000-000000000001' $$, $$ values ('confirmed', 'pending') $$, 'confirmed, with the fee still owed');
select is((select count(*)::int from public.notifications
  where user_id = 'b1000000-0000-0000-0000-000000000003'
    and data ->> 'consultationId' = 'b1200000-0000-0000-0000-000000000001'),
  1, 'the owner is told once');

-- ---------- Paying for it afterwards would only be sent back ----------
select pg_temp.act_as('b1000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.init_consult_online_payment('b1200000-0000-0000-0000-000000000001', 'card') $$,
  'This consultation cannot be paid for', 'an accepted one cannot be paid for online');

-- ---------- A blocked vet ----------
reset role;
-- A trigger lets only admins block people
set local session_replication_role = replica;
update public.profiles set is_blocked = true where id = 'b1000000-0000-0000-0000-000000000001';
set local session_replication_role = origin;
select pg_temp.act_as('b1000000-0000-0000-0000-000000000001');
select throws_ok('select pg_temp.accept(5)', '42501', 'account_blocked', 'a blocked vet cannot accept');

select * from finish();

rollback;
