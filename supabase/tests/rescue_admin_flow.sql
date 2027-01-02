-- From a report to a rescuer's list: an admin accepts, the nearest rescuer who fits is asked and answers.
begin;
select plan(12);

insert into auth.users (id, email) select ('d1000000-0000-0000-0000-00000000000' || n)::uuid, 'flow-' || n || '@pranora.test' from generate_series(1, 6) n;
insert into public.profiles (id, full_name)
  select ('d1000000-0000-0000-0000-00000000000' || n)::uuid, 'Flow ' || n from generate_series(1, 6) n
on conflict (id) do nothing;
-- 1 admin, 2 reporter. Rescuers: 3 fits, 4 is too far away, 5 is not free, 6 is nearest but takes only cats
insert into public.user_roles (user_id, role, status) values
  ('d1000000-0000-0000-0000-000000000001', 'admin', 'verified'),
  ('d1000000-0000-0000-0000-000000000003', 'rescuer', 'verified'),
  ('d1000000-0000-0000-0000-000000000004', 'rescuer', 'verified'),
  ('d1000000-0000-0000-0000-000000000005', 'rescuer', 'verified'),
  ('d1000000-0000-0000-0000-000000000006', 'rescuer', 'verified')
on conflict (user_id, role) do update set status = 'verified';
-- A corner of the sea, so that no other rescuer is near
insert into public.rescuer_profiles (user_id, base_location, radius_km, species, is_available) values
  ('d1000000-0000-0000-0000-000000000003', st_setsrid(st_makepoint(88.02, 18.0), 4326), 10, '{dog,cat}', true),
  ('d1000000-0000-0000-0000-000000000004', st_setsrid(st_makepoint(88.50, 18.0), 4326), 10, '{dog,cat}', true),
  ('d1000000-0000-0000-0000-000000000005', st_setsrid(st_makepoint(88.00, 18.0), 4326), 10, '{dog,cat}', false),
  ('d1000000-0000-0000-0000-000000000006', st_setsrid(st_makepoint(88.01, 18.0), 4326), 10, '{cat}', true)
on conflict (user_id) do update set base_location = excluded.base_location, radius_km = excluded.radius_km,
  species = excluded.species, is_available = excluded.is_available;
insert into public.animal_reports (id, reporter_id, kind, species, urgency, description, location) values
  ('d2000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000002', 'injured', 'dog', 'low', 'Hurt leg',
   st_setsrid(st_makepoint(88.0, 18.0), 4326));

create function pg_temp.act_as(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'd1000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', 'd1000000-0000-0000-0000-00000000000' || n, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.the_case() returns uuid language sql security definer as $$
  select id from public.rescue_cases where report_id = 'd2000000-0000-0000-0000-000000000001';
$$;
create function pg_temp.the_offer() returns uuid language sql security definer as $$
  select id from public.rescue_assignments where case_id = pg_temp.the_case() and status = 'offered';
$$;
grant execute on all functions in schema pg_temp to authenticated;

-- ---------- The admin accepts ----------
select pg_temp.act_as(3);
select throws_ok(
  $$select public.review_animal_report('d2000000-0000-0000-0000-000000000001', true)$$,
  null, null, 'a rescuer cannot accept a report'
);
select pg_temp.act_as(1);
select isnt(public.review_animal_report('d2000000-0000-0000-0000-000000000001', true), null, 'an admin opens the case');
select results_eq(
  $$select rescuer_id from public.nearby_rescuers(18.0, 88.0, null, 'dog')$$,
  $$values ('d1000000-0000-0000-0000-000000000003'::uuid)$$,
  'only the rescuer who is free, near enough and takes dogs fits'
);
select lives_ok(
  $$select public.assign_rescuer(pg_temp.the_case(), 'd1000000-0000-0000-0000-000000000003')$$,
  'the case is offered'
);

-- ---------- The rescuer's list ----------
select pg_temp.act_as(4);
select is((select count(*)::int from public.my_rescue_offer_previews()), 0, 'another rescuer does not see it');
select pg_temp.act_as(3);
select is(
  (select count(*)::int from public.rescue_assignments a join public.rescue_cases c on c.id = a.case_id
   where a.rescuer_id = auth.uid() and a.status = 'offered'),
  1, 'it is among the new cases of the rescuer'
);
select is((select description from public.my_rescue_offer_previews()), 'Hurt leg', 'with what happened');
select is(public.respond_to_assignment(pg_temp.the_offer(), false, 'Too far'), false, 'the rescuer may decline');

-- ---------- The admin follows it ----------
select pg_temp.act_as(1);
select is(
  (select a.status || ', ' || c.status || ', ' || a.decline_reason from public.rescue_cases c
   join public.rescue_assignments a on a.case_id = c.id where c.id = pg_temp.the_case()),
  'declined, under_review, Too far', 'the admin reads the answer and the reason'
);
select lives_ok(
  $$select public.assign_rescuer(pg_temp.the_case(), 'd1000000-0000-0000-0000-000000000003')$$,
  'it can be offered again'
);
select pg_temp.act_as(3);
select is(public.respond_to_assignment(pg_temp.the_offer(), true), true, 'the rescuer accepts');
select pg_temp.act_as(1);
select is(
  (select status || ' ' || assigned_rescuer_id from public.rescue_cases where id = pg_temp.the_case()),
  'rescue_in_progress d1000000-0000-0000-0000-000000000003', 'the admin sees who is on the way'
);

select * from finish();
rollback;
