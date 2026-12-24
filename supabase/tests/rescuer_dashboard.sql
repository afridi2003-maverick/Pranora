-- ============================================================
-- Rescuer dashboard: a rescuer changes only their own cases and settings
-- ============================================================

begin;

select no_plan();

-- Users: 01 reporter, 02 rescuer, 03 another rescuer, 04 rescuer whose verification was taken away, 05 admin
insert into auth.users (id)
  select ('af000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('af000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status) values
  ('af000000-0000-0000-0000-000000000002', 'rescuer', 'verified'),
  ('af000000-0000-0000-0000-000000000003', 'rescuer', 'verified'),
  ('af000000-0000-0000-0000-000000000004', 'rescuer', 'suspended'),
  ('af000000-0000-0000-0000-000000000005', 'admin', 'verified')
on conflict do nothing;

-- Case 1 is open, case 2 was closed while its offer was waiting, case 3 is offered to 04
insert into public.animal_reports (id, reporter_id, kind, species, urgency, contact_phone, location, status)
  select ('af100000-0000-0000-0000-00000000000' || n)::uuid, 'af000000-0000-0000-0000-000000000001', 'injured', 'dog', 'high',
         '+8801700000001', st_setsrid(st_makepoint(90.41, 23.71), 4326), 'assigned'
  from generate_series(1, 3) n;
insert into public.rescue_cases (id, report_id, outcome, status)
  select ('af200000-0000-0000-0000-00000000000' || n)::uuid, ('af100000-0000-0000-0000-00000000000' || n)::uuid,
         (case when n = 2 then 'treated' end)::public.rescue_outcome,
         (case when n = 2 then 'closed' else 'assigned' end)::public.rescue_status
  from generate_series(1, 3) n;
insert into public.rescue_assignments (id, case_id, rescuer_id, assigned_by)
  select ('af300000-0000-0000-0000-00000000000' || n)::uuid, ('af200000-0000-0000-0000-00000000000' || n)::uuid,
         (case when n = 3 then 'af000000-0000-0000-0000-000000000004' else 'af000000-0000-0000-0000-000000000002' end)::uuid,
         'af000000-0000-0000-0000-000000000005'
  from generate_series(1, 3) n;

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;

-- ---------- A rescuer who is no longer verified ----------
select pg_temp.act_as('af000000-0000-0000-0000-000000000004');
select throws_ok($$ select public.respond_to_assignment('af300000-0000-0000-0000-000000000003', true) $$, 'Only a verified rescuer can accept a case', 'an unverified rescuer cannot accept a case');
select is_empty($$ select id from public.animal_reports $$, 'an unverified rescuer cannot read the report');
select lives_ok($$ select public.respond_to_assignment('af300000-0000-0000-0000-000000000003', false, 'Away') $$, 'an unverified rescuer can still decline, so the case goes back');

-- ---------- The rescuer ----------
select pg_temp.act_as('af000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.respond_to_assignment('af300000-0000-0000-0000-000000000002', true) $$, 'This case is no longer open', 'accepting cannot reopen a closed case');
select throws_ok($$ select public.respond_to_assignment('af300000-0000-0000-0000-000000000002', false) $$, 'This case is no longer open', 'declining cannot reopen a closed case');
select lives_ok($$ select public.respond_to_assignment('af300000-0000-0000-0000-000000000001', true) $$, 'a verified rescuer accepts an open case');
select results_eq($$ select id from public.rescue_cases where assigned_rescuer_id = auth.uid() $$, $$ values ('af200000-0000-0000-0000-000000000001'::uuid) $$, 'the accepted case is theirs');
select lives_ok($$ insert into public.rescue_case_updates (case_id, author_id, note) values ('af200000-0000-0000-0000-000000000001', auth.uid(), 'On my way') $$, 'they can add a note to it');
select throws_ok($$ insert into public.rescue_case_updates (case_id, author_id, note) values ('af200000-0000-0000-0000-000000000003', auth.uid(), 'x') $$, '42501', null, 'they cannot add a note to a case that is not theirs');
select throws_ok($$ insert into public.rescue_case_updates (case_id, author_id, note) values ('af200000-0000-0000-0000-000000000001', auth.uid(), repeat('x', 1101)) $$, '23514', null, 'a note cannot be endless');
select throws_ok($$ insert into public.rescue_case_updates (case_id, author_id, photos) values ('af200000-0000-0000-0000-000000000001', auth.uid(), array_fill('x'::text, array[7])) $$, '23514', null, 'an update has at most 6 photos');

select lives_ok($$ select public.upsert_rescuer_profile(auth.uid(), 23.7, 90.4, null, 10, '{dog}', true) $$, 'a rescuer saves their own area');
select throws_ok($$ select public.upsert_rescuer_profile(auth.uid(), null, null, null, 500, null, null) $$, '23514', null, 'an area cannot be larger than 100 km');
select throws_ok($$ select public.upsert_rescuer_profile(auth.uid(), null, null, null, null, '{}', null) $$, '23514', null, 'a rescuer chooses at least one animal');
select lives_ok($$ select public.upsert_rescuer_profile(auth.uid(), null, null, null, null, null, false) $$, 'a rescuer can take a break');
select results_eq($$ select radius_km, species::text, is_available, base_location is not null from public.rescuer_profiles where user_id = auth.uid() $$, $$ values (10.0::numeric(4,1), '{dog}', false, true) $$, 'taking a break keeps the other settings');

-- ---------- Another rescuer ----------
select pg_temp.act_as('af000000-0000-0000-0000-000000000003');
select is_empty($$ select id from public.rescue_cases $$, 'another rescuer cannot see the case');
select is_empty($$ select id from public.rescue_case_updates $$, 'another rescuer cannot read its notes');
select is_empty($$ select user_id from public.rescuer_profiles $$, 'another rescuer cannot see where they are based');
select throws_ok($$ select public.upsert_rescuer_profile('af000000-0000-0000-0000-000000000002', null, null, null, null, null, true) $$, null, null, 'another rescuer cannot change their settings');
select throws_ok($$ select public.close_rescue_case('af200000-0000-0000-0000-000000000001', 'treated') $$, null, null, 'another rescuer cannot close their case');

-- ---------- The rescuer finishes ----------
select pg_temp.act_as('af000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.close_rescue_case('af200000-0000-0000-0000-000000000001', 'treated', 'ok') $$, 'the rescuer completes the case');

reset role;
select * from finish();

rollback;