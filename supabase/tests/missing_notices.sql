-- Notices for reviews, bookings and reminders reach the right person, once.
begin;
select no_plan();

insert into auth.users (id) values
  ('ad000000-0000-0000-0000-000000000001'), ('ad000000-0000-0000-0000-000000000002'),
  ('ad000000-0000-0000-0000-000000000003'), ('ad000000-0000-0000-0000-000000000004')
on conflict (id) do nothing;
insert into public.profiles (id, full_name) values
  ('ad000000-0000-0000-0000-000000000001', 'Owner'), ('ad000000-0000-0000-0000-000000000002', 'Other'),
  ('ad000000-0000-0000-0000-000000000003', 'Admin'), ('ad000000-0000-0000-0000-000000000004', 'Clinic')
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status) values
  ('ad000000-0000-0000-0000-000000000003', 'admin', 'verified'),
  ('ad000000-0000-0000-0000-000000000001', 'rescuer', 'pending'),
  ('ad000000-0000-0000-0000-000000000002', 'rescuer', 'pending'),
  ('ad000000-0000-0000-0000-000000000004', 'provider', 'pending');
insert into public.providers (id, owner_user_id, type, name_en, name_bn, phone, verification) values
  ('ad000000-0000-0000-0000-0000000000a1', 'ad000000-0000-0000-0000-000000000004', 'vet_clinic', 'Test Clinic', 'টেস্ট ক্লিনিক', '+8801700000000', 'pending');

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.as_owner() returns void language sql as $$
  select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true),
         set_config('request.jwt.claim.role', '', true), set_config('role', 'postgres', true);
$$;

-- Role reviews
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select is_empty($$ update public.user_roles set status = 'verified'
  where user_id = 'ad000000-0000-0000-0000-000000000001' and role = 'rescuer' returning role $$,
  'a person cannot approve their own role');
select pg_temp.act_as('ad000000-0000-0000-0000-000000000003');
update public.user_roles set status = 'verified'
  where user_id = 'ad000000-0000-0000-0000-000000000001' and role = 'rescuer';
update public.user_roles set status = 'rejected', review_note = 'Phone did not answer'
  where user_id = 'ad000000-0000-0000-0000-000000000002' and role = 'rescuer';
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select results_eq($$ select title_en from public.notifications $$, array['Request approved'],
  'an approved person gets one notice, and sees only their own');
select pg_temp.act_as('ad000000-0000-0000-0000-000000000002');
select results_eq($$ select body_en from public.notifications $$,
  array['Role: Rescuer. Reason: Phone did not answer'], 'a refused person reads the reason');

-- Provider reviews, and a role the person's own registration sets
select pg_temp.as_owner();
select set_config('request.jwt.claims', '{"sub":"ad000000-0000-0000-0000-000000000004","role":"authenticated"}', true),
       set_config('request.jwt.claim.sub', 'ad000000-0000-0000-0000-000000000004', true);
update public.user_roles set status = 'verified'
  where user_id = 'ad000000-0000-0000-0000-000000000004' and role = 'provider';
select is_empty($$ select id from public.notifications where user_id = 'ad000000-0000-0000-0000-000000000004' $$,
  'registering again does not announce an approval');
select pg_temp.act_as('ad000000-0000-0000-0000-000000000003');
update public.providers set verification = 'verified' where id = 'ad000000-0000-0000-0000-0000000000a1';
select pg_temp.as_owner();
select results_eq($$ select title_en from public.notifications where user_id = 'ad000000-0000-0000-0000-000000000004' $$,
  array['Business verified'], 'the owner of a verified clinic is told');

-- Bookings
insert into public.provider_locations (id, provider_id, address_en, address_bn, location) values
  ('ad000000-0000-0000-0000-0000000000b1', 'ad000000-0000-0000-0000-0000000000a1', 'Dhaka', 'ঢাকা',
   st_setsrid(st_makepoint(90.4, 23.8), 4326)::geography);
insert into public.provider_services (id, location_id, service_id, price)
  select 'ad000000-0000-0000-0000-0000000000c1', 'ad000000-0000-0000-0000-0000000000b1', id, 500
  from public.services order by id limit 1;
insert into public.bookings (id, code, owner_id, location_id, provider_service_id, type, status, starts_at)
select ('ad000000-0000-0000-0000-0000000000d' || n)::uuid, 'PRN-TEST0' || n,
       'ad000000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-0000000000b1',
       'ad000000-0000-0000-0000-0000000000c1', 'home_visit', 'pending', now() + gap
from (values (1, interval '23 hours 50 minutes'), (2, interval '50 minutes'), (3, interval '3 hours'),
             (4, interval '23 hours 40 minutes')) as v(n, gap);
delete from public.notifications;

update public.bookings set status = 'confirmed' where code like 'PRN-TEST0%';
select is((select count(*)::int from public.notifications
  where user_id = 'ad000000-0000-0000-0000-000000000001' and title_en = 'Booking Confirmed'), 4,
  'the owner is told about every confirmed booking');
update public.bookings set status = 'cancelled_by_provider' where code = 'PRN-TEST03';
select results_eq($$ select data ->> 'code' from public.notifications where title_en = 'Booking Cancelled' $$,
  array['PRN-TEST03'], 'the owner is told when the provider cancels');

-- Appointment reminders
delete from public.notifications;
select pg_temp.act_as('ad000000-0000-0000-0000-000000000002');
select throws_ok($$ select * from public.send_booking_reminders() $$, '42501', null, 'people cannot send reminders');
select throws_ok($$ insert into public.booking_reminders (booking_id, user_id, reminder_window, remind_at, status)
  values ('ad000000-0000-0000-0000-0000000000d1', 'ad000000-0000-0000-0000-000000000002', '24h', now(), 'cancelled') $$,
  '42501', null, 'nobody can switch off a reminder for someone else''s booking');
select public.cancel_booking_reminders('ad000000-0000-0000-0000-0000000000d1');
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select public.cancel_booking_reminders('ad000000-0000-0000-0000-0000000000d4');
select is((select count(*)::int from public.schedule_booking_reminders(
    'ad000000-0000-0000-0000-0000000000d1', now() + interval '23 hours 50 minutes', false, false)), 1,
  'a reminder whose time has passed is left alone, one that is still ahead is switched off');
select pg_temp.as_owner();
select results_eq($$ select code || ' ' || reminder_window from public.send_booking_reminders() order by 1 $$,
  array['PRN-TEST01 24h', 'PRN-TEST02 1h'], 'each booking is reminded in its window, except when switched off');
select is_empty($$ select * from public.send_booking_reminders() $$, 'nobody is reminded twice');
select is((select count(*)::int from public.notifications where user_id = 'ad000000-0000-0000-0000-000000000001'), 2,
  'each reminder is one notice');
update public.bookings set starts_at = now() + interval '23 hours 30 minutes' where code = 'PRN-TEST01';
select results_eq($$ select code from public.send_booking_reminders() $$, array['PRN-TEST01'],
  'a booking moved to another time is reminded again');

-- Health reminders
delete from public.notifications;
select public.notify('ad000000-0000-0000-0000-000000000001', 'vaccine_due',
  '{"reminder_type":"medicine","pet_name":"Milo","title":"Secret tablet"}', array['in_app', 'push']);
select results_eq($$ select title_en || ' | ' || body_en from public.notifications $$,
  array['Time for medicine | Pet: Milo. See the details on your reminders page.'], 'a health reminder has a text');
select is_empty($$ select id from public.notifications n where n::text like '%Secret tablet%' $$,
  'the name of the medicine is not copied into the notice');
select is(public.booking_time_text('2026-12-27 04:30:00+00', 'bn'), '২৭/১২/২০২৬, সকাল ১০:৩০', 'times are in Dhaka time');

-- A broken notice must not block the change itself
alter function public.create_notification(uuid, text, text, text, text, jsonb, text) rename to create_notification_off;
update public.bookings set status = 'cancelled_by_provider' where code = 'PRN-TEST02';
select is((select status::text from public.bookings where code = 'PRN-TEST02'), 'cancelled_by_provider',
  'a booking still changes when its notice fails');

select * from finish();
rollback;
