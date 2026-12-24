-- ============================================================
-- Rescue access: a rescuer reaches only the cases given to them
-- ============================================================

begin;

select no_plan();

-- Users: 01 reporter, 02 rescuer A, 03 rescuer B, 04 admin, 05 ordinary user
insert into auth.users (id)
  select ('ae000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('ae000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;

insert into public.user_roles (user_id, role, status) values
  ('ae000000-0000-0000-0000-000000000002', 'rescuer', 'verified'),
  ('ae000000-0000-0000-0000-000000000003', 'rescuer', 'verified'),
  ('ae000000-0000-0000-0000-000000000004', 'admin', 'verified')
on conflict do nothing;

-- Report 1 is offered to rescuer A; report 2 has a case but no rescuer
insert into public.animal_reports (id, reporter_id, kind, species, urgency, contact_phone, location, status) values
  ('ae100000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000001', 'injured', 'dog', 'low', '+8801700000001', st_setsrid(st_makepoint(90.41234, 23.71234), 4326), 'assigned'),
  ('ae100000-0000-0000-0000-000000000002', 'ae000000-0000-0000-0000-000000000001', 'injured', 'cat', 'low', '+8801700000001', st_setsrid(st_makepoint(90.42345, 23.72345), 4326), 'under_review');

insert into public.rescue_cases (id, report_id, status) values
  ('ae200000-0000-0000-0000-000000000001', 'ae100000-0000-0000-0000-000000000001', 'assigned'),
  ('ae200000-0000-0000-0000-000000000002', 'ae100000-0000-0000-0000-000000000002', 'under_review');

insert into public.rescue_assignments (id, case_id, rescuer_id, assigned_by, status) values
  ('ae300000-0000-0000-0000-000000000001', 'ae200000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000002', 'ae000000-0000-0000-0000-000000000004', 'offered');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;

select ok(not has_function_privilege('anon', 'public.my_rescue_offer_previews()', 'execute'), 'signed-out visitors cannot read offers');
select ok(not has_function_privilege('anon', 'public.close_rescue_case(uuid, public.rescue_outcome, text, uuid)', 'execute'), 'signed-out visitors cannot close cases');

-- ---------- Before accepting ----------
select pg_temp.act_as('ae000000-0000-0000-0000-000000000002');
select is_empty($$ select id from public.animal_reports $$, 'an offer does not open the full report');
select is((select count(*)::int from public.my_rescue_offer_previews()), 1, 'the offered rescuer gets a preview');
select is((select round(approx_lat::numeric, 5) from public.my_rescue_offer_previews()), 23.71000, 'the preview shows only a rough area');
select ok(not exists (select 1 from public.my_rescue_offer_previews() p where to_jsonb(p)::text like '%+88017%'), 'the preview has no phone number');
select is_empty($$ update public.rescue_assignments set case_id = 'ae200000-0000-0000-0000-000000000002' returning id $$, 'a rescuer cannot point an assignment at another case');

-- ---------- People with no part in the case ----------
select pg_temp.act_as('ae000000-0000-0000-0000-000000000003');
select is_empty($$ select id from public.animal_reports $$, 'another rescuer cannot read the reports');
select is_empty($$ select assignment_id from public.my_rescue_offer_previews() $$, 'another rescuer gets no preview');
select throws_ok($$ select public.respond_to_assignment('ae300000-0000-0000-0000-000000000001', true) $$, null, null, 'another rescuer cannot accept the offer');
select throws_ok($$ select public.close_rescue_case('ae200000-0000-0000-0000-000000000002', 'treated') $$, null, null, 'a rescuer cannot close a case with no rescuer');

select pg_temp.act_as('ae000000-0000-0000-0000-000000000005');
select throws_ok($$ select public.close_rescue_case('ae200000-0000-0000-0000-000000000002', 'treated') $$, null, null, 'an ordinary user cannot close a case with no rescuer');

-- ---------- After accepting ----------
select pg_temp.act_as('ae000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.respond_to_assignment('ae300000-0000-0000-0000-000000000001', true) $$, 'the offered rescuer can accept');
select results_eq($$ select id, contact_phone from public.animal_reports $$,
  $$ values ('ae100000-0000-0000-0000-000000000001'::uuid, '+8801700000001') $$, 'the assigned rescuer sees that report and its phone, and no other');
select is_empty($$ update public.rescue_cases set report_id = 'ae100000-0000-0000-0000-000000000002' returning id $$, 'a rescuer cannot point their case at another report');

select pg_temp.act_as('ae000000-0000-0000-0000-000000000003');
select throws_ok($$ insert into public.rescue_case_updates (case_id, author_id, note) values ('ae200000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000003', 'x') $$, '42501', null, 'another rescuer cannot post on the case');
select throws_ok($$ select public.close_rescue_case('ae200000-0000-0000-0000-000000000001', 'treated') $$, null, null, 'another rescuer cannot close the case');

select pg_temp.act_as('ae000000-0000-0000-0000-000000000002');
select lives_ok($$ insert into public.rescue_case_updates (case_id, author_id, note) values ('ae200000-0000-0000-0000-000000000001', 'ae000000-0000-0000-0000-000000000002', 'On site') $$, 'the assigned rescuer can post an update');
select lives_ok($$ select public.close_rescue_case('ae200000-0000-0000-0000-000000000001', 'treated', 'ok') $$, 'the assigned rescuer can close the case');

-- ---------- Rescue staff and the reporter still see what they need ----------
select pg_temp.act_as('ae000000-0000-0000-0000-000000000004');
select is((select count(*)::int from public.animal_reports where reporter_id = 'ae000000-0000-0000-0000-000000000001'), 2, 'an admin still sees every report');
select pg_temp.act_as('ae000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.animal_reports), 2, 'the reporter still sees their own reports');

reset role;
select * from finish();

rollback;
