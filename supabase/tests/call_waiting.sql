-- ============================================================
-- Who is in the call room, and when the other person is told
-- ============================================================

begin;

select no_plan();

-- Users: 01 the vet, 02 another vet, 03 the owner, 04 a stranger
insert into auth.users (id)
  select ('b2000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('b2000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.vets (id, user_id, full_name_en, bvc_reg_no, verification) values
  ('b2100000-0000-0000-0000-000000000001', 'b2000000-0000-0000-0000-000000000001', 'Dr One', 'BVC-WAIT-1', 'verified'),
  ('b2100000-0000-0000-0000-000000000002', 'b2000000-0000-0000-0000-000000000002', 'Dr Two', 'BVC-WAIT-2', 'verified');

-- 1 is open, 2 is not accepted, 3 is too early, 4 is long past, 5 is open for the finishing test
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at, status)
  select ('b2200000-0000-0000-0000-00000000000' || n)::uuid, 'b2000000-0000-0000-0000-000000000003',
         'b2100000-0000-0000-0000-000000000001', 'Not eating', 500,
         now() + case n when 3 then interval '2 hours' when 4 then interval '-2 hours' else interval '0' end,
         case when n = 2 then 'pending_payment' else 'confirmed' end
  from generate_series(1, 5) n;

create function pg_temp.act_as(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'b2000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', 'b2000000-0000-0000-0000-00000000000' || n, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.consult(n int) returns uuid language sql as $$
  select ('b2200000-0000-0000-0000-00000000000' || n)::uuid;
$$;
create function pg_temp.room(n int) returns uuid language sql security definer as $$
  select id from public.call_sessions where consultation_id = ('b2200000-0000-0000-0000-00000000000' || n)::uuid;
$$;
create function pg_temp.notices(n int) returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where user_id = ('b2000000-0000-0000-0000-00000000000' || n)::uuid and data ->> 'type' = 'call_waiting';
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------- Joining when it is not allowed ----------
select pg_temp.act_as(3);
select throws_ok('select public.join_call(pg_temp.consult(2))', 'Call is not open: not_confirmed', 'not before the vet accepts');
select throws_ok('select public.join_call(pg_temp.consult(3))', 'Call is not open: early', 'not hours before the time');
select throws_ok('select public.join_call(pg_temp.consult(4))', 'Call is not open: over', 'not hours after the time');
select pg_temp.act_as(4);
select throws_ok('select public.join_call(pg_temp.consult(1))', '42501', 'Call not found', 'a stranger cannot join');
select throws_ok('select public.get_call_info(pg_temp.consult(1))', '42501', 'Call not found', 'or see who is waiting');
select pg_temp.act_as(2);
select throws_ok('select public.join_call(pg_temp.consult(1))', '42501', 'Call not found', 'another vet cannot join');

-- ---------- The owner waits ----------
select pg_temp.act_as(3);
select lives_ok('select public.join_call(pg_temp.consult(1))', 'the owner joins');
select is(pg_temp.notices(1), 1, 'the vet is told');
select lives_ok('select public.join_call(pg_temp.consult(1))', 'the owner joins again at once');
select is(pg_temp.notices(1), 1, 'the vet is not told twice in a minute');
select pg_temp.act_as(1);
select is(public.get_call_info(pg_temp.consult(1)) ->> 'otherWaiting', 'true', 'the vet sees that the owner is waiting');

select pg_temp.act_as(3);
select is(public.get_call_info(pg_temp.consult(1)) ->> 'otherWaiting', 'false', 'the owner sees nobody waiting');
select lives_ok('select public.leave_call(pg_temp.room(1))', 'the owner leaves before the vet came');
select pg_temp.act_as(1);
select is(public.get_call_info(pg_temp.consult(1)) ->> 'otherWaiting', 'false', 'the vet sees that nobody waits any more');
reset role;
select is((select status from public.call_sessions where id = pg_temp.room(1)), 'pending', 'the room stays open');

-- A minute later
update public.call_sessions set waiting_notice_at = now() - interval '1 minute' where id = pg_temp.room(1);
select pg_temp.act_as(3);
select lives_ok('select public.join_call(pg_temp.consult(1))', 'the owner comes back');
select is(pg_temp.notices(1), 2, 'the vet is told again');

-- ---------- Reporting that the call is still open ----------
select pg_temp.act_as(4);
select throws_ok('select public.touch_call(pg_temp.room(1))', '42501', 'Call not found', 'a stranger cannot report for a call');
select pg_temp.act_as(2);
select throws_ok('select public.touch_call(pg_temp.room(1))', '42501', 'Call not found', 'nor can another vet');
select throws_ok('select public.mark_call_presence(pg_temp.room(1), ''vet'')', '42501', null, 'the inner function is not for people');
reset role;
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
select throws_ok('select public.touch_call(pg_temp.room(1))', '42501', 'Authentication required', 'nobody reports without an account');
set local role anon;
select throws_ok('select public.touch_call(gen_random_uuid())', '42501', null, 'a signed-out person cannot call it');
reset role;
-- A trigger lets only admins block people
set local session_replication_role = replica;
update public.profiles set is_blocked = true where id = 'b2000000-0000-0000-0000-000000000003';
set local session_replication_role = origin;
select pg_temp.act_as(3);
select throws_ok('select public.touch_call(pg_temp.room(1))', '42501', 'This account is suspended or blocked', 'a blocked account cannot report');
select throws_ok('select public.join_call(pg_temp.consult(1))', '42501', 'This account is suspended or blocked', 'or join');
reset role;
set local session_replication_role = replica;
update public.profiles set is_blocked = false where id = 'b2000000-0000-0000-0000-000000000003';
set local session_replication_role = origin;

-- The owner's phone lost its connection, so it stopped reporting
update public.call_sessions
set owner_seen_at = now() - interval '2 minutes', waiting_notice_at = now() - interval '2 minutes'
where id = pg_temp.room(1);
select pg_temp.act_as(1);
select lives_ok('select public.join_call(pg_temp.consult(1))', 'the vet joins an empty room');
select is(pg_temp.notices(3), 1, 'the owner is told that the vet is waiting');
reset role;
select is((select status from public.call_sessions where id = pg_temp.room(1)), 'pending', 'one person alone does not start the call');
select pg_temp.act_as(3);
select lives_ok('select public.touch_call(pg_temp.room(1))', 'the owner is back');
reset role;
select is((select status from public.call_sessions where id = pg_temp.room(1)), 'active', 'both together start the call');
select is((select status::text from public.online_consultations where id = pg_temp.consult(1)), 'in_call', 'and the consultation');

-- ---------- Both are there ----------
update public.call_sessions set waiting_notice_at = now() - interval '2 minutes' where id = pg_temp.room(1);
select pg_temp.act_as(1);
select lives_ok('select public.join_call(pg_temp.consult(1))', 'the vet opens the call on another device');
select is(pg_temp.notices(3), 1, 'nobody is told while the other is in the room');

-- ---------- Finishing ----------
select pg_temp.act_as(3);
select throws_ok('select public.leave_call(pg_temp.room(1), true)', '42501', 'Only the vet can finish the consultation', 'the owner cannot finish it');
reset role;
update public.call_sessions set started_at = now() - interval '5 minutes' where id = pg_temp.room(1);
select pg_temp.act_as(1);
select lives_ok('select public.leave_call(pg_temp.room(1), true)', 'the vet finishes it');
reset role;
select is((select status || ' ' || duration_seconds from public.call_sessions where id = pg_temp.room(1)), 'ended 300', 'the call has its real length');
select is((select status::text from public.online_consultations where id = pg_temp.consult(1)), 'completed', 'the consultation is completed');
select pg_temp.act_as(3);
select lives_ok('select public.touch_call(pg_temp.room(1))', 'a late report does no harm');
reset role;
select is((select status from public.call_sessions where id = pg_temp.room(1)), 'ended', 'and does not open the call again');

-- The vet finishes although the reports of the owner never arrived
select pg_temp.act_as(3);
select lives_ok('select public.join_call(pg_temp.consult(5))', 'the owner joins the last one');
reset role;
update public.call_sessions set owner_seen_at = null where id = pg_temp.room(5);
select pg_temp.act_as(1);
select lives_ok('select public.join_call(pg_temp.consult(5))', 'the vet too');
select lives_ok('select public.leave_call(pg_temp.room(5), true)', 'and finishes it');
reset role;
select is((select status::text from public.online_consultations where id = pg_temp.consult(5)), 'completed', 'it is completed all the same');

select * from finish();

rollback;
