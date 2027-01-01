-- ============================================================
-- A vet closes an online consultation whose owner never joined
-- ============================================================

begin;

select no_plan();

-- Users: 01 the vet, 02 another vet, 03 the owner
insert into auth.users (id)
  select ('c2000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('c2000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.vets (id, user_id, full_name_en, bvc_reg_no, verification) values
  ('c2100000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', 'Dr One', 'BVC-ABS-1', 'verified'),
  ('c2100000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000002', 'Dr Two', 'BVC-ABS-2', 'verified');

-- 1 is 20 minutes late, 2 only 10, 3 is not accepted, 4 is late but the owner joined, 5 is late and paid below
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at, status)
  select ('c2200000-0000-0000-0000-00000000000' || n)::uuid, 'c2000000-0000-0000-0000-000000000003',
         'c2100000-0000-0000-0000-000000000001', 'Not eating', 500,
         now() - make_interval(mins => case when n = 2 then 10 else 20 + n end),
         case when n in (3, 5) then 'pending_payment' else 'confirmed' end
  from generate_series(1, 5) n;
insert into public.call_sessions (consultation_id, call_type, status, room_name, owner_user_id, vet_user_id, owner_joined_at, vet_joined_at) values
  ('c2200000-0000-0000-0000-000000000001', 'video', 'pending', 'absent-1', 'c2000000-0000-0000-0000-000000000003', 'c2000000-0000-0000-0000-000000000001', null, now()),
  ('c2200000-0000-0000-0000-000000000004', 'video', 'pending', 'absent-4', 'c2000000-0000-0000-0000-000000000003', 'c2000000-0000-0000-0000-000000000001', now(), null);

-- The payment confirms the fifth one
insert into public.payments (consultation_id, user_id, amount, method, status, gateway_tran_id)
  values ('c2200000-0000-0000-0000-000000000005', 'c2000000-0000-0000-0000-000000000003', 500, 'card', 'pending', 'ABS-TEST-5');
update public.payments set status = 'paid' where gateway_tran_id = 'ABS-TEST-5';

create function pg_temp.act_as(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c2000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', 'c2000000-0000-0000-0000-00000000000' || n, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.absent(n int) returns boolean language sql as $$
  select public.mark_consult_owner_absent(('c2200000-0000-0000-0000-00000000000' || n)::uuid);
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------- Who may not ----------
select function_privs_are('public', 'mark_consult_owner_absent', array['uuid'], 'anon', '{}'::text[], 'not for signed-out visitors');
select pg_temp.act_as(3);
select throws_ok('select pg_temp.absent(1)', '42501', 'consult_not_found', 'not the owner');
select pg_temp.act_as(2);
select throws_ok('select pg_temp.absent(1)', '42501', 'consult_not_found', 'not another vet');

-- ---------- When not ----------
select pg_temp.act_as(1);
select throws_ok('select pg_temp.absent(2)', 'consult_too_early', 'not in the first 15 minutes');
select throws_ok('select pg_temp.absent(3)', 'consult_not_open', 'not a request that was never accepted');
select throws_ok('select pg_temp.absent(4)', 'consult_owner_joined', 'not when the owner did join');

-- ---------- Closing ----------
select is(pg_temp.absent(1), false, 'an unpaid one is closed, with nothing to decide');
select throws_ok('select pg_temp.absent(1)', 'consult_not_open', 'only once');
select ok(public.can_contact_person('c2000000-0000-0000-0000-000000000003'), 'the vet still sees who it was');
reset role;
select is((select status || ' ' || (owner_absent_at is not null) from public.online_consultations
  where id = 'c2200000-0000-0000-0000-000000000001'), 'cancelled true', 'it is closed as absent');
select is((select status from public.call_sessions where room_name = 'absent-1'), 'missed', 'and its room too');
select is((select count(*)::int from public.notifications
  where user_id = 'c2000000-0000-0000-0000-000000000003' and data ->> 'type' = 'consult_owner_absent'), 1, 'the owner is told');

-- ---------- A paid fee waits for an admin ----------
select is((select refund_status from public.payments where gateway_tran_id = 'ABS-TEST-5'), 'none', 'the fee is not in question yet');
select pg_temp.act_as(1);
select is(pg_temp.absent(5), true, 'a paid one is closed');
reset role;
select is((select refund_status || ' ' || refund_amount::integer from public.payments where gateway_tran_id = 'ABS-TEST-5'), 'requested 500', 'and an admin has to decide');
select is((select count(*)::int from public.provider_earnings_ledger
  where consultation_id = 'c2200000-0000-0000-0000-000000000005'), 0, 'the vet earns nothing from it');

select * from finish();

rollback;
