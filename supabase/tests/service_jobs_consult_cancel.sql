-- ============================================================
-- Sitter and trainer jobs, consultation cancel, removed adoption posts, pet taxi switch
-- ============================================================

begin;

select no_plan();

-- Users: 1 pet owner, 2 sitter and trainer, 3 another person, 4 vet, 5 admin
insert into auth.users (id)
  select ('5e000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('5e000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
update public.profiles set full_name = 'Owner', phone = '+8801799000001'
where id = '5e000000-0000-0000-0000-000000000001';
insert into public.user_roles (user_id, role, status) values
  ('5e000000-0000-0000-0000-000000000004', 'vet', 'verified'),
  ('5e000000-0000-0000-0000-000000000005', 'admin', 'verified'),
  ('5e000000-0000-0000-0000-000000000001', 'adoption_lister', 'verified')
on conflict do nothing;
update public.vets set id = '5e500000-0000-0000-0000-000000000004', consultation_fee = 500, online_consult = true
where user_id = '5e000000-0000-0000-0000-000000000004';

insert into public.sitters (id, user_id, full_name_bn, full_name_en, bio_bn, bio_en, hourly_rate, is_verified) values
  ('5e100000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-000000000002', 'স', 'S', 'b', 'b', 200, true);
insert into public.trainers (id, user_id, full_name_bn, full_name_en, bio_bn, bio_en, session_rate, package_rate, is_verified) values
  ('5e200000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-000000000002', 'ট', 'T', 'b', 'b', 300, 1500, true);
insert into public.pets (id, owner_id, name, species) values
  ('5e600000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-000000000001', 'Moti', 'dog');

create function pg_temp.act_as(p_user int) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    case when p_user is null then '{"role":"anon"}'
    else json_build_object('sub', '5e000000-0000-0000-0000-00000000000' || p_user, 'role', 'authenticated')::text end, true);
  perform set_config('role', case when p_user is null then 'anon' else 'authenticated' end, true);
end $$;
grant execute on function pg_temp.act_as(int) to public;

-- ── Jobs ────────────────────────────────────────────────────

select pg_temp.act_as(1);
insert into public.sitting_bookings (id, sitter_id, owner_id, pet_id, service_type, start_date, start_time, duration_hours, address)
  select ('5e300000-0000-0000-0000-00000000000' || n)::uuid, '5e100000-0000-0000-0000-000000000001',
         '5e000000-0000-0000-0000-000000000001', '5e600000-0000-0000-0000-000000000001', 'dog_walking',
         (now() at time zone 'Asia/Dhaka')::date + n - 1, '10:00 AM', 2, 'Road 1'
  from generate_series(1, 2) n;
insert into public.training_bookings (id, trainer_id, owner_id, package_type, booking_mode, start_date, address) values
  ('5e400000-0000-0000-0000-000000000001', '5e200000-0000-0000-0000-000000000001',
   '5e000000-0000-0000-0000-000000000001', 'obedience', 'single_session', (now() at time zone 'Asia/Dhaka')::date, 'Road 1');

select is(public.get_my_service_jobs(), '{"isWorker": false, "jobs": []}'::jsonb, 'a pet owner has no jobs');
select throws_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000001', 'confirmed') $$,
  '42501', 'Booking not found', 'the owner cannot accept their own booking');
select throws_ok($$ update public.sitting_bookings set status = 'confirmed' where id = '5e300000-0000-0000-0000-000000000001' $$,
  'P0001', 'This booking can only be cancelled before it starts', 'nor by writing to the table');

select pg_temp.act_as(3);
select throws_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000001', 'confirmed') $$,
  '42501', 'Booking not found', 'another person cannot accept it');
select pg_temp.act_as(null);
select throws_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000001', 'confirmed') $$,
  '42501', null, 'nor can a signed-out visitor');
select throws_ok($$ select public.get_my_service_jobs() $$, '42501', null, 'who cannot list jobs either');

select pg_temp.act_as(2);
select is(jsonb_array_length(public.get_my_service_jobs()->'jobs'), 3, 'the sitter and trainer sees all three jobs');
select is((select count(*)::int from public.notifications where title_en in ('Pet sitting', 'Pet training')), 3,
  'and was told about each');
select is((select count(*)::int from jsonb_array_elements(public.get_my_service_jobs()->'jobs') j where j->>'ownerPhone' is not null), 0,
  'the phone is hidden before accepting');
select lives_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000001', 'confirmed') $$, 'accepts');
select is((select j->>'ownerPhone' from jsonb_array_elements(public.get_my_service_jobs()->'jobs') j
  where j->>'id' = '5e300000-0000-0000-0000-000000000001'), '+8801799000001', 'and then sees the phone');
select throws_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000001', 'completed') $$,
  'P0001', null, 'a job that has not started cannot be finished');
select lives_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000002', 'confirmed') $$, 'accepts the next one');
select throws_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000002', 'in_progress') $$,
  'P0001', 'This booking has not started yet', 'but cannot start it a day early');
select throws_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000002', null) $$,
  'P0001', null, 'an empty state is refused');
select lives_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000001', 'in_progress') $$, 'starts');
select lives_ok($$ select public.update_service_job('sitting', '5e300000-0000-0000-0000-000000000001', 'completed') $$, 'finishes');
select lives_ok($$ select public.update_service_job('training', '5e400000-0000-0000-0000-000000000001', 'cancelled') $$, 'refuses the training');
select throws_ok($$ select public.update_service_job('training', '5e400000-0000-0000-0000-000000000001', 'confirmed') $$,
  'P0001', null, 'a refused booking stays refused');

select pg_temp.act_as(1);
select is((select count(*)::int from public.notifications where data->>'type' = 'service_booking'), 5, 'the owner heard each answer');
select lives_ok($$ update public.sitting_bookings set status = 'cancelled' where id = '5e300000-0000-0000-0000-000000000002' $$,
  'the owner still cancels an accepted booking');

reset role;
update public.sitters set is_verified = false where id = '5e100000-0000-0000-0000-000000000001';
select pg_temp.act_as(1);
select throws_ok($$ insert into public.sitting_bookings (sitter_id, owner_id, service_type, start_date, duration_hours, address)
  values ('5e100000-0000-0000-0000-000000000001', '5e000000-0000-0000-0000-000000000001', 'dog_walking', current_date + 1, 2, 'Road 1') $$,
  'P0001', 'Sitter not available', 'an unverified sitter cannot be booked');

-- ── Consultations: 1 unpaid, 2 paid, 3 paid and past, 4 in a call ───

reset role;
select set_config('request.jwt.claims', '', true);
insert into public.online_consultations (id, owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at, status, payment_status)
select ('5e700000-0000-0000-0000-00000000000' || n)::uuid, '5e000000-0000-0000-0000-000000000001',
       '5e500000-0000-0000-0000-000000000004', 'x', 500,
       now() + case when n = 3 then interval '-5 minutes' else interval '1 day' end,
       (array['pending_payment', 'confirmed', 'confirmed', 'in_call'])[n],
       case when n = 1 then 'pending' else 'paid' end
from generate_series(1, 4) n;
insert into public.payments (consultation_id, user_id, amount, method, status, gateway_tran_id)
select ('5e700000-0000-0000-0000-00000000000' || n)::uuid, '5e000000-0000-0000-0000-000000000001', 500, 'card',
       case when n = 1 then 'pending' else 'paid' end::payment_status, 'SJ-TEST-' || n
from generate_series(1, 2) n;

select pg_temp.act_as(3);
select throws_ok($$ select public.cancel_online_consultation('5e700000-0000-0000-0000-000000000002') $$,
  '42501', 'Consultation not found', 'another person cannot cancel');
select pg_temp.act_as(4);
select throws_ok($$ select public.cancel_online_consultation('5e700000-0000-0000-0000-000000000002') $$,
  '42501', 'Consultation not found', 'nor the vet this way');
select pg_temp.act_as(null);
select throws_ok($$ select public.cancel_online_consultation('5e700000-0000-0000-0000-000000000002') $$,
  '42501', null, 'nor a signed-out visitor');

select pg_temp.act_as(1);
select is(public.cancel_online_consultation('5e700000-0000-0000-0000-000000000001'), false, 'unpaid: cancelled, no refund');
select is(public.cancel_online_consultation('5e700000-0000-0000-0000-000000000002'), true, 'paid: cancelled with a refund request');
select throws_ok($$ select public.cancel_online_consultation('5e700000-0000-0000-0000-000000000002') $$, 'P0001', null, 'not twice');
select throws_ok($$ select public.cancel_online_consultation('5e700000-0000-0000-0000-000000000003') $$,
  'P0001', 'The time of this consultation has passed', 'not after its time');
select throws_ok($$ select public.cancel_online_consultation('5e700000-0000-0000-0000-000000000004') $$, 'P0001', null, 'not during the call');
select is((select refund_status from public.payments where gateway_tran_id = 'SJ-TEST-2'), 'requested', 'an admin finds the refund request');

reset role;
select set_config('request.jwt.claims', '', true);
select is((select count(*)::int from public.notifications
  where user_id = '5e000000-0000-0000-0000-000000000004' and data->>'type' = 'consult_cancelled'), 1, 'the vet hears only about the paid one');
update public.payments set status = 'paid' where gateway_tran_id = 'SJ-TEST-1';
select is((select refund_status from public.payments where gateway_tran_id = 'SJ-TEST-1'), 'requested', 'money that arrives late is refunded');
select is((select status from public.online_consultations where id = '5e700000-0000-0000-0000-000000000001'), 'cancelled', 'and the visit stays cancelled');

-- ── Adoption posts ──────────────────────────────────────────

insert into public.adoption_listings (id, pet_id, posted_by, species, title_en, district_id, status)
select '5e800000-0000-0000-0000-000000000001', '5e600000-0000-0000-0000-000000000001',
       '5e000000-0000-0000-0000-000000000001', 'dog', 't', min(id), 'removed' from public.districts;
select pg_temp.act_as(1);
select throws_ok($$ update public.adoption_listings set status = 'available' where id = '5e800000-0000-0000-0000-000000000001' $$,
  '42501', 'An admin removed this post', 'the poster cannot publish a removed post');
select pg_temp.act_as(5);
select lives_ok($$ update public.adoption_listings set status = 'available' where id = '5e800000-0000-0000-0000-000000000001' $$,
  'an admin can bring it back');
select pg_temp.act_as(1);
select lives_ok($$ update public.adoption_listings set status = 'withdrawn' where id = '5e800000-0000-0000-0000-000000000001' $$,
  'then the poster can take it down as usual');

-- ── Pet taxi ────────────────────────────────────────────────

reset role;
select is((select value->'pet_taxi' from public.app_settings where key = 'feature_flags'), 'false'::jsonb, 'pet taxi is off');
select is((select value->'shop' from public.app_settings where key = 'feature_flags'), 'true'::jsonb, 'the other switches are untouched');

select * from finish();
rollback;
