-- ============================================================
-- Online hours: who sets them, and that owners book only inside them
-- ============================================================

begin;

select no_plan();

-- Users: 01 the vet, 02 another vet, 03 an owner, 04 another owner
insert into auth.users (id)
  select ('c1000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('c1000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.vets (id, user_id, full_name_en, bvc_reg_no, verification, online_consult, consultation_fee) values
  ('c1100000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'Dr One', 'BVC-HRS-1', 'verified', true, 500),
  ('c1100000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000002', 'Dr Two', 'BVC-HRS-2', 'verified', true, 600);
insert into public.pets (id, owner_id, name, species) values
  ('c1300000-0000-0000-0000-000000000003', 'c1000000-0000-0000-0000-000000000003', 'Moti', 'cat');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
-- A time of day in Dhaka, two days from now
create function pg_temp.at(p_time time) returns timestamptz language sql as $$
  select ((now() at time zone 'Asia/Dhaka')::date + 2 + p_time) at time zone 'Asia/Dhaka';
$$;
create function pg_temp.week(p_start text, p_end text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('weekday', d, 'startTime', p_start, 'endTime', p_end, 'slotMinutes', 20))
  from generate_series(0, 6) d;
$$;
create function pg_temp.book(p_time time) returns uuid language sql as $$
  select (public.create_online_consultation('c1100000-0000-0000-0000-000000000001', null, 'video', 'Not eating', 1, pg_temp.at(p_time))).id;
$$;

-- ---------- Who may set hours ----------
set local role anon;
select throws_ok($$ select public.save_online_hours('[]') $$, '42501', null, 'a signed-out person cannot set hours');
reset role;
select pg_temp.act_as('c1000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.save_online_hours('[]') $$, '42501', 'Only a verified vet has online hours', 'an owner cannot set hours');
select throws_ok($$ insert into public.online_consult_hours (vet_id, weekday, start_time, end_time)
  values ('c1100000-0000-0000-0000-000000000001', 1, '09:00', '10:00') $$, '42501', null, 'nobody writes the table directly');

-- ---------- Without hours nothing can be booked ----------
select throws_ok($$ select pg_temp.book('19:00') $$, 'consult_time_unavailable', 'no hours, no booking');

select pg_temp.act_as('c1000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.save_online_hours(pg_temp.week('19:00', '20:10')) $$, 'the vet sets the week');
select pg_temp.act_as('c1000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.save_online_hours(pg_temp.week('08:00', '09:00')) $$, 'another vet sets their own');
select is((select count(*)::int from public.online_consult_hours
  where vet_id = 'c1100000-0000-0000-0000-000000000001' and start_time = '19:00'), 7, 'and leaves the first vet''s alone');

-- ---------- Booking ----------
select pg_temp.act_as('c1000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.online_consult_slots('c1100000-0000-0000-0000-000000000001',
  (now() at time zone 'Asia/Dhaka')::date + 2, 1)), 3, 'three whole visits fit');
select throws_ok($$ select pg_temp.book('18:40') $$, 'consult_time_unavailable', 'before the hours');
select throws_ok($$ select pg_temp.book('19:10') $$, 'consult_time_unavailable', 'between two visits');
select throws_ok($$ select pg_temp.book('20:00') $$, 'consult_time_unavailable', 'a visit that would end after the hours');
select lives_ok($$ select pg_temp.book('19:00') $$, 'inside the hours');
select is((select fee_bdt from public.online_consultations where owner_user_id = 'c1000000-0000-0000-0000-000000000003'),
  500, 'the fee is still the vet''s own');

select pg_temp.act_as('c1000000-0000-0000-0000-000000000004');
select throws_ok($$ select pg_temp.book('19:00') $$, 'consult_time_unavailable', 'the same time is not sold twice');

-- ---------- Declining frees the time ----------
reset role;
update public.online_consultations set payment_status = 'paid' where owner_user_id = 'c1000000-0000-0000-0000-000000000003';
create temp table request as select id from public.online_consultations
  where owner_user_id = 'c1000000-0000-0000-0000-000000000003';
grant select on request to authenticated;
select pg_temp.act_as('c1000000-0000-0000-0000-000000000002');
select throws_ok($$ select public.decline_consultation((select id from request)) $$, '42501', 'consult_not_found', 'another vet cannot decline');
select pg_temp.act_as('c1000000-0000-0000-0000-000000000001');
select lives_ok($$ select public.decline_consultation((select id from request)) $$, 'the vet declines');
select throws_ok($$ select public.decline_consultation((select id from request)) $$, 'consult_not_waiting', 'only once');
select pg_temp.act_as('c1000000-0000-0000-0000-000000000004');
select lives_ok($$ select pg_temp.book('19:00') $$, 'the time is free again');

-- ---------- A day off closes the online hours too ----------
reset role;
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('c1400000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'vet_clinic', 'Clinic', '+8801700000000', 'verified');
insert into public.provider_locations (id, provider_id, name_en, address_en, upazila_id, location)
  select 'c1500000-0000-0000-0000-000000000001', 'c1400000-0000-0000-0000-000000000001', 'Clinic', 'Dhaka',
    (select id from public.upazilas limit 1), extensions.ST_SetSRID(extensions.ST_MakePoint(90.4, 23.8), 4326)::extensions.geography;
insert into public.availability_exceptions (location_id, date, is_closed)
  values ('c1500000-0000-0000-0000-000000000001', (now() at time zone 'Asia/Dhaka')::date + 2, true);
select pg_temp.act_as('c1000000-0000-0000-0000-000000000004');
select throws_ok($$ select pg_temp.book('19:20') $$, 'consult_time_unavailable', 'no booking on a day off');

-- ---------- The vet sees who is asking, and only that vet ----------
reset role;
insert into public.online_consultations (owner_user_id, vet_id, pet_id, chief_complaint, fee_bdt, scheduled_at, payment_status) values
  ('c1000000-0000-0000-0000-000000000003', 'c1100000-0000-0000-0000-000000000001', 'c1300000-0000-0000-0000-000000000003', 'Weak', 500, pg_temp.at('19:40'), 'paid');
select pg_temp.act_as('c1000000-0000-0000-0000-000000000001');
select ok(public.can_treat_pet('c1300000-0000-0000-0000-000000000003'), 'the vet sees the patient of a waiting request');
select ok(public.can_contact_person('c1000000-0000-0000-0000-000000000003'), 'and its owner');
select pg_temp.act_as('c1000000-0000-0000-0000-000000000002');
select ok(not public.can_treat_pet('c1300000-0000-0000-0000-000000000003'), 'another vet does not see the patient');
select ok(not public.can_contact_person('c1000000-0000-0000-0000-000000000003'), 'nor the owner');

reset role;
update public.online_consultations set scheduled_at = now() - interval '2 days'
  where pet_id = 'c1300000-0000-0000-0000-000000000003';
select pg_temp.act_as('c1000000-0000-0000-0000-000000000001');
select ok(not public.can_treat_pet('c1300000-0000-0000-0000-000000000003'), 'an old unanswered request gives no access');

select * from finish();

rollback;
