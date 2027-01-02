-- An accepted report goes to everyone in range, the first yes wins, and notices can be closed.
begin;
select plan(20);

insert into auth.users (id, email) select ('d4000000-0000-0000-0000-00000000000' || n)::uuid, 'offer-' || n || '@pranora.test' from generate_series(1, 6) n;
insert into public.profiles (id, full_name)
  select ('d4000000-0000-0000-0000-00000000000' || n)::uuid, 'Offer ' || n from generate_series(1, 6) n
on conflict (id) do nothing;
-- 1 admin, 2 owner. Rescuers: 3 and 4 fit, 5 is not free, 6 is too far away
insert into public.user_roles (user_id, role, status) values
  ('d4000000-0000-0000-0000-000000000001', 'admin', 'verified'),
  ('d4000000-0000-0000-0000-000000000002', 'owner', 'verified'),
  ('d4000000-0000-0000-0000-000000000003', 'rescuer', 'verified'),
  ('d4000000-0000-0000-0000-000000000004', 'rescuer', 'verified'),
  ('d4000000-0000-0000-0000-000000000005', 'rescuer', 'verified'),
  ('d4000000-0000-0000-0000-000000000006', 'rescuer', 'verified')
on conflict (user_id, role) do update set status = 'verified';
-- A corner of the sea, so that no other rescuer is near
insert into public.rescuer_profiles (user_id, base_location, radius_km, species, is_available) values
  ('d4000000-0000-0000-0000-000000000003', st_setsrid(st_makepoint(87.02, 17.0), 4326), 10, '{dog}', true),
  ('d4000000-0000-0000-0000-000000000004', st_setsrid(st_makepoint(87.03, 17.0), 4326), 10, '{dog}', true),
  ('d4000000-0000-0000-0000-000000000005', st_setsrid(st_makepoint(87.00, 17.0), 4326), 10, '{dog}', false),
  ('d4000000-0000-0000-0000-000000000006', st_setsrid(st_makepoint(87.50, 17.0), 4326), 10, '{dog}', true)
on conflict (user_id) do update set base_location = excluded.base_location, radius_km = excluded.radius_km,
  species = excluded.species, is_available = excluded.is_available;
insert into public.animal_reports (id, reporter_id, kind, species, urgency, description, location)
select ('d5000000-0000-0000-0000-00000000000' || n)::uuid, 'd4000000-0000-0000-0000-000000000002',
  (case when n < 3 then 'injured' else 'lost' end)::public.animal_report_kind, 'dog', 'low', 'Test',
  st_setsrid(st_makepoint(87.0, 17.0), 4326)
from generate_series(1, 4) n;

create function pg_temp.act_as(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'd4000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', 'd4000000-0000-0000-0000-00000000000' || n, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.accept(n int) returns uuid language sql as $$
  select public.review_animal_report(('d5000000-0000-0000-0000-00000000000' || n)::uuid, true);
$$;
-- Answers as "rescuer status" for a report, so a test reads every one at once
create function pg_temp.answers(n int) returns text language sql security definer as $$
  select string_agg(right(a.rescuer_id::text, 1) || ' ' || a.status, ', ' order by a.rescuer_id)
  from public.rescue_assignments a join public.rescue_cases c on c.id = a.case_id
  where c.report_id = ('d5000000-0000-0000-0000-00000000000' || n)::uuid;
$$;
create function pg_temp.offer_of(n int, rescuer int) returns uuid language sql security definer as $$
  select a.id from public.rescue_assignments a join public.rescue_cases c on c.id = a.case_id
  where c.report_id = ('d5000000-0000-0000-0000-00000000000' || n)::uuid
    and a.rescuer_id = ('d4000000-0000-0000-0000-00000000000' || rescuer)::uuid;
$$;
create function pg_temp.state_of(n int) returns text language sql security definer as $$
  select r.status::text from public.animal_reports r where r.id = ('d5000000-0000-0000-0000-00000000000' || n)::uuid;
$$;
create function pg_temp.notices(rescuer int) returns int language sql security definer as $$
  select count(*)::int from public.notifications
  where user_id = ('d4000000-0000-0000-0000-00000000000' || rescuer)::uuid and data->>'type' = 'rescue_offer';
$$;
grant execute on all functions in schema pg_temp to authenticated;

select pg_temp.act_as(1);
select isnt(pg_temp.accept(1), null, 'an admin accepts');
select is(pg_temp.answers(1), '3 offered, 4 offered', 'everyone free and in range is asked');
select is(pg_temp.notices(3) + pg_temp.notices(4), 2, 'both are told');

select pg_temp.act_as(3);
select is(public.respond_to_assignment(pg_temp.offer_of(1, 3), false, 'Busy'), false, 'one says no');
select is(pg_temp.state_of(1), 'assigned', 'the other can still say yes');
select pg_temp.act_as(4);
select is(public.respond_to_assignment(pg_temp.offer_of(1, 4), true), true, 'the other says yes');
select is(pg_temp.answers(1), '3 declined, 4 accepted', 'and has the case');
select is(pg_temp.state_of(1), 'rescue_in_progress', 'the rescue goes on');

select pg_temp.act_as(1);
select pg_temp.accept(2);
select pg_temp.act_as(4);
select public.respond_to_assignment(pg_temp.offer_of(2, 4), true);
select is(pg_temp.answers(2), '3 withdrawn, 4 accepted', 'the first yes takes it from the others');
select pg_temp.act_as(3);
select throws_ok($$select public.respond_to_assignment(pg_temp.offer_of(2, 3), true)$$, null, null, 'a later yes is refused');
select pg_temp.act_as(1);
select throws_ok(
  $$select public.assign_rescuer((select id from public.rescue_cases where report_id = 'd5000000-0000-0000-0000-000000000002'),
    'd4000000-0000-0000-0000-000000000003')$$,
  null, null, 'nobody is asked about a case someone has'
);

-- ---------- Later ----------
reset role;
insert into public.animal_reports (id, reporter_id, kind, species, urgency, description, location) values
  ('d5000000-0000-0000-0000-000000000005', 'd4000000-0000-0000-0000-000000000002', 'found', 'dog', 'low', 'Test',
   st_setsrid(st_makepoint(86.0, 17.0), 4326));
select pg_temp.act_as(1);
select pg_temp.accept(5);
select is(pg_temp.answers(5), null, 'nobody is in range yet');
select pg_temp.act_as(5);
update public.rescuer_profiles set is_available = true, base_location = st_setsrid(st_makepoint(86.0, 17.0), 4326)
where user_id = auth.uid();
select is(pg_temp.answers(5), '5 offered', 'who comes into range later is asked then');
select throws_ok($$select public.offer_open_case(gen_random_uuid())$$, '42501', null, 'nobody can send offers by hand');

-- ---------- Lost pets ----------
select pg_temp.act_as(1);
select throws_ok($$select pg_temp.accept(3)$$, null, null, 'a lost pet is no rescue');
select pg_temp.act_as(3);
select throws_ok($$select public.close_lost_notice('d5000000-0000-0000-0000-000000000003')$$, '42501', null, 'a stranger cannot close a notice');
select pg_temp.act_as(2);
select lives_ok($$select public.close_lost_notice('d5000000-0000-0000-0000-000000000003')$$, 'the owner can');
select throws_ok($$select public.close_lost_notice('d5000000-0000-0000-0000-000000000001')$$, '42501', null, 'but not a rescue report');
select pg_temp.act_as(1);
select public.close_lost_notice('d5000000-0000-0000-0000-000000000004');
select is(pg_temp.state_of(3) || ' ' || pg_temp.state_of(4), 'closed rejected', 'an admin takes one down');
select is(
  (select count(*)::int from public.lost_found_board where id in ('d5000000-0000-0000-0000-000000000003', 'd5000000-0000-0000-0000-000000000004')),
  0, 'neither is on the board'
);

select * from finish();
rollback;
