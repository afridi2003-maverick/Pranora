-- ============================================================
-- Access control regression tests
-- Each block proves both sides: the attack is refused and the
-- legitimate user can still do their job.
-- ============================================================

begin;

select no_plan();

-- Users: 01 customer, 02 clinic owner, 03 owner of an unrelated clinic, 04 admin
insert into auth.users (id) values
  ('ac000000-0000-0000-0000-000000000001'),
  ('ac000000-0000-0000-0000-000000000002'),
  ('ac000000-0000-0000-0000-000000000003'),
  ('ac000000-0000-0000-0000-000000000004')
on conflict (id) do nothing;

insert into public.profiles (id) values
  ('ac000000-0000-0000-0000-000000000001'),
  ('ac000000-0000-0000-0000-000000000002'),
  ('ac000000-0000-0000-0000-000000000003'),
  ('ac000000-0000-0000-0000-000000000004')
on conflict (id) do nothing;

insert into public.user_roles (user_id, role, status) values
  ('ac000000-0000-0000-0000-000000000002', 'provider', 'verified'),
  ('ac000000-0000-0000-0000-000000000003', 'provider', 'verified'),
  ('ac000000-0000-0000-0000-000000000004', 'admin', 'verified')
on conflict do nothing;

insert into public.providers (id, owner_user_id, type, name_en, name_bn, phone, verification) values
  ('ac100000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000002', 'vet_clinic', 'Clinic A', 'ক', '+8801700000001', 'verified'),
  ('ac100000-0000-0000-0000-000000000002', 'ac000000-0000-0000-0000-000000000003', 'vet_clinic', 'Clinic B', 'খ', '+8801700000002', 'verified');

insert into public.provider_locations (id, provider_id, location) values
  ('ac200000-0000-0000-0000-000000000001', 'ac100000-0000-0000-0000-000000000001', st_setsrid(st_makepoint(90.37, 23.74), 4326));

insert into public.services (id, category_id, slug, name_bn, name_en)
  select 99001, min(id), 'ac-test', 'ট', 'T' from public.service_categories;

insert into public.provider_services (id, location_id, service_id, price) values
  ('ac300000-0000-0000-0000-000000000001', 'ac200000-0000-0000-0000-000000000001', 99001, 500);

insert into public.bookings (id, code, owner_id, location_id, provider_service_id, type, status, starts_at, price) values
  ('ac400000-0000-0000-0000-000000000001', 'PRN-ACTEST', 'ac000000-0000-0000-0000-000000000001',
   'ac200000-0000-0000-0000-000000000001', 'ac300000-0000-0000-0000-000000000001', 'home_visit', 'pending', now() + interval '5 days', 500);

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;

-- ---------- Booking RPCs ----------
select ok(not has_function_privilege('anon', 'public.record_cash_payment(uuid, numeric)', 'execute'), 'signed-out visitors cannot record payments');
select ok(not has_function_privilege('anon', 'public.update_booking_status(uuid, public.booking_status, text)', 'execute'), 'signed-out visitors cannot change booking status');

select pg_temp.act_as('ac000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.update_booking_status('ac400000-0000-0000-0000-000000000001', 'confirmed') $$, null, null, 'an unrelated clinic cannot confirm the booking');
select throws_ok($$ select public.record_cash_payment('ac400000-0000-0000-0000-000000000001', 1) $$, null, null, 'an unrelated clinic cannot mark the booking paid');
select throws_ok($$ select public.cancel_booking('ac400000-0000-0000-0000-000000000001', 'x') $$, null, null, 'an unrelated clinic cannot cancel the booking');

select pg_temp.act_as('ac000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.record_cash_payment('ac400000-0000-0000-0000-000000000001', 1) $$, null, null, 'the customer cannot mark their own booking paid');

select pg_temp.act_as('ac000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.update_booking_status('ac400000-0000-0000-0000-000000000001', 'confirmed') $$, 'the clinic can confirm its booking');
select lives_ok($$ select public.record_cash_payment('ac400000-0000-0000-0000-000000000001', 500) $$, 'the clinic can record a cash payment');

-- ---------- Direct writes to money and booking tables ----------
select pg_temp.act_as('ac000000-0000-0000-0000-000000000001');
select throws_ok($$ insert into public.payments (booking_id, user_id, amount, method, status, gateway_tran_id) values ('ac400000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001', 1, 'bkash', 'paid', 'FAKE') $$, '42501', null, 'customers cannot create payments');
select throws_ok($$ insert into public.orders (code, owner_id, provider_id, shipping_address, phone, subtotal, total, payment_status) values ('FAKE', 'ac000000-0000-0000-0000-000000000001', 'ac100000-0000-0000-0000-000000000001', 'a', '1', 1, 1, 'paid') $$, '42501', null, 'customers cannot create orders directly');
select is_empty($$ update public.bookings set price = 1 where id = 'ac400000-0000-0000-0000-000000000001' returning id $$, 'customers cannot edit their booking price');

-- ---------- Provider trust fields ----------
select throws_ok($$ insert into public.providers (owner_user_id, type, name_en, phone, verification) values ('ac000000-0000-0000-0000-000000000001', 'vet_clinic', 'Fake', '1', 'verified') $$, null, null, 'nobody can register an already verified clinic');
select lives_ok($$ insert into public.providers (owner_user_id, type, name_en, phone, verification) values ('ac000000-0000-0000-0000-000000000001', 'vet_clinic', 'New', '1', 'pending') $$, 'an application for review is accepted');
select throws_ok($$ update public.providers set verification = 'verified' where name_en = 'New' $$, null, null, 'owners cannot verify themselves');
select lives_ok($$ update public.providers set phone = '2' where name_en = 'New' $$, 'owners can still edit contact details');

-- ---------- Schedules and booking times ----------
select pg_temp.act_as('ac000000-0000-0000-0000-000000000003');
select throws_ok($$ select public.save_schedule_rules('ac200000-0000-0000-0000-000000000001', null, '[]') $$, null, null, 'an unrelated clinic cannot change opening hours');
select is_empty($$ select id from public.bookings where id = 'ac400000-0000-0000-0000-000000000001' $$, 'an unrelated clinic cannot read the booking');

select pg_temp.act_as('ac000000-0000-0000-0000-000000000002');
select lives_ok($$ select public.save_schedule_rules('ac200000-0000-0000-0000-000000000001', null,
  (select jsonb_agg(jsonb_build_object('weekday', d, 'startTime', '10:00', 'endTime', '17:00', 'mode', 'slot', 'slotMinutes', 20, 'capacity', 1)) from generate_series(0, 6) d)) $$, 'the clinic can set its opening hours');
select isnt_empty($$ select id from public.bookings where id = 'ac400000-0000-0000-0000-000000000001' $$, 'the clinic can read its booking');

create function pg_temp.slot(p_days int, p_time time) returns timestamptz language sql as $$
  select ((now() at time zone 'Asia/Dhaka')::date + p_days + p_time) at time zone 'Asia/Dhaka' $$;
create function pg_temp.book(p_at timestamptz) returns jsonb language sql as $$
  select public.create_booking('ac200000-0000-0000-0000-000000000001', 'ac300000-0000-0000-0000-000000000001', 'slot', null, null, p_at) $$;

select pg_temp.act_as('ac000000-0000-0000-0000-000000000001');
select throws_ok($$ select pg_temp.book(pg_temp.slot(-7, '10:20')) $$, null, null, 'a past slot is refused');
select throws_ok($$ select pg_temp.book(pg_temp.slot(7, '03:00')) $$, null, null, 'a slot outside opening hours is refused');
select throws_ok($$ select pg_temp.book(pg_temp.slot(7, '10:07')) $$, null, null, 'a time between slots is refused');
select throws_ok($$ select pg_temp.book(pg_temp.slot(7, '16:50')) $$, null, null, 'a slot that runs past closing is refused');
select lives_ok($$ select pg_temp.book(pg_temp.slot(7, '10:20')) $$, 'an open slot can be booked');
select throws_ok($$ select pg_temp.book(pg_temp.slot(7, '10:20')) $$, null, null, 'the same slot cannot be booked twice');
select is((select price from public.bookings where starts_at = pg_temp.slot(7, '10:20')), 500.00, 'the price comes from the clinic');
select lives_ok($$ select public.reschedule_booking((select id from public.bookings where starts_at = pg_temp.slot(7, '10:20')), pg_temp.slot(8, '11:00')) $$, 'a booking can be moved to an open slot');
select lives_ok($$ select public.cancel_booking((select id from public.bookings where starts_at = pg_temp.slot(8, '11:00')), 'x') $$, 'a booking can be cancelled');
select throws_ok($$ select public.reschedule_booking((select id from public.bookings where starts_at = pg_temp.slot(8, '11:00')), pg_temp.slot(9, '11:00')) $$, null, null, 'a cancelled booking cannot be revived');

-- ---------- Rescue reports ----------
select lives_ok($$ insert into public.animal_reports (reporter_id, kind, species, urgency, location) values ('ac000000-0000-0000-0000-000000000001', 'injured', 'dog', 'critical', st_setsrid(st_makepoint(90.4, 23.7), 4326)) $$, 'a critical rescue report is saved');
reset role;
select isnt_empty($$ select id from public.notifications where user_id = 'ac000000-0000-0000-0000-000000000004' $$, 'an admin is alerted when no shelter covers the area');

-- ---------- Admin role and blocked accounts ----------
select pg_temp.act_as('ac000000-0000-0000-0000-000000000001');
select throws_ok($$ insert into public.user_roles (user_id, role, status) values ('ac000000-0000-0000-0000-000000000001', 'admin', 'pending') $$, '42501', null, 'admin rights cannot be requested');
select lives_ok($$ insert into public.user_roles (user_id, role, status) values ('ac000000-0000-0000-0000-000000000001', 'rescuer', 'pending') $$, 'other roles can be requested');

reset role;
select set_config('request.jwt.claim.role', 'service_role', true);
insert into public.payments (booking_id, user_id, amount, method, status, gateway_tran_id)
  values ('ac400000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001', 500, 'bkash', 'paid', 'AC-TRAN');
update public.bookings set status = 'cancelled_by_provider' where id = 'ac400000-0000-0000-0000-000000000001';
select is((select refund_status from public.payments where gateway_tran_id = 'AC-TRAN'), 'requested', 'cancelling a paid booking requests a refund');
update public.profiles set account_status = 'blocked', is_blocked = true where id = 'ac000000-0000-0000-0000-000000000001';

select pg_temp.act_as('ac000000-0000-0000-0000-000000000001');
select throws_ok($$ update public.profiles set is_blocked = false where id = 'ac000000-0000-0000-0000-000000000001' $$, null, null, 'a blocked user cannot unblock themselves');
select throws_ok($$ select pg_temp.book(pg_temp.slot(10, '10:20')) $$, null, null, 'a blocked user cannot book');

-- ---------- Names of other people ----------
reset role;
update public.profiles set full_name = 'Customer', phone = '+8801700000099' where id = 'ac000000-0000-0000-0000-000000000001';
select pg_temp.act_as('ac000000-0000-0000-0000-000000000002');
select is((select phone from public.people where id = 'ac000000-0000-0000-0000-000000000001'), '+8801700000099', 'a clinic can contact the owner who booked');
select pg_temp.act_as('ac000000-0000-0000-0000-000000000003');
select is_empty($$ select 1 from public.people where id = 'ac000000-0000-0000-0000-000000000001' $$, 'an unrelated clinic cannot see that owner');
select throws_ok($$ update public.people set full_name = 'x' $$, '42501', null, 'nobody can write through the people view');

-- ---------- Payments, email codes, limits, orders ----------
reset role;
select set_config('request.jwt.claim.role', 'service_role', true);
update public.profiles set account_status = 'active', is_blocked = false where id = 'ac000000-0000-0000-0000-000000000001';
insert into public.bookings (id, code, owner_id, location_id, provider_service_id, type, status, starts_at, price)
  select 'ac400000-0000-0000-0000-000000000009', 'AC-PAY', owner_id, location_id, provider_service_id, 'slot', 'pending', now() + interval '20 days', 1000
  from public.bookings where id = 'ac400000-0000-0000-0000-000000000001';
insert into public.payments (booking_id, user_id, amount, method, status, gateway_tran_id)
  values ('ac400000-0000-0000-0000-000000000009', 'ac000000-0000-0000-0000-000000000001', 1000, 'bkash', 'pending', 'AC-PAY-1');

select throws_ok($$ select public.verify_and_complete_payment('AC-PAY-1', 'V1', '{"amount": 10, "currency": "BDT"}') $$, null, null, 'a payment of the wrong amount is refused');
select throws_ok($$ select public.verify_and_complete_payment('AC-PAY-1', 'V1', '{}') $$, null, null, 'a payment without a confirmed amount is refused');
select lives_ok($$ select public.verify_and_complete_payment('AC-PAY-1', 'V1', '{"amount": 1000, "currency": "BDT"}') $$, 'a confirmed payment completes');
select is((select status::text || '/' || payment_status::text from public.bookings where id = 'ac400000-0000-0000-0000-000000000009'), 'confirmed/paid', 'the paid booking is confirmed');
select is((select count(*)::int from public.provider_earnings_ledger where booking_id = 'ac400000-0000-0000-0000-000000000009'), 0, 'nothing is earned before the visit');
update public.bookings set status = 'completed' where id = 'ac400000-0000-0000-0000-000000000009';
select is((select net_amount from public.provider_earnings_ledger where booking_id = 'ac400000-0000-0000-0000-000000000009'), 950.00, 'the provider earns 95% after the visit');

insert into public.email_verifications (id, user_id, email, purpose, code_hash, token_hash, expires_at)
  values ('ac500000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000001', 'ac@test.local', 'account_email',
    encode(sha256(convert_to('ac500000-0000-0000-0000-000000000001:ac@test.local:123456', 'UTF8')), 'hex'), 'x', now() + interval '10 minutes');
select pg_temp.act_as('ac000000-0000-0000-0000-000000000001');
select is((select count(*)::int from generate_series(1, 5) n where (public.confirm_email_verification('ac@test.local', '00000' || n) ->> 'success')::boolean), 0, 'wrong email codes are refused');
select is(public.confirm_email_verification('ac@test.local', '123456') ->> 'code', 'too_many_attempts', 'after five wrong codes even the right one is refused');
select throws_ok($$ select public.take_request_slot('k', 1, 60) $$, '42501', null, 'users cannot touch the request limits');
select throws_ok($$ select public.check_signup_duplicates('+8801700000099', null) $$, '42501', null, 'users cannot look up who has an account');

reset role;
update auth.users set phone = '8801700000099', phone_confirmed_at = now() where id = 'ac000000-0000-0000-0000-000000000001';
select pg_temp.act_as('ac000000-0000-0000-0000-000000000001');
select throws_ok($$ update public.profiles set phone = '+8801711111111' where id = 'ac000000-0000-0000-0000-000000000001' $$, null, null, 'a confirmed phone number cannot be swapped for someone else''s');
select lives_ok($$ update public.profiles set full_name = 'Customer Two' where id = 'ac000000-0000-0000-0000-000000000001' $$, 'the rest of the profile can still be edited');

reset role;
select set_config('request.jwt.claim.role', 'service_role', true);
select is((select array_agg(public.take_request_slot('k', 2, 60) > 0) from generate_series(1, 3)), array[false, false, true], 'the third request over a limit of two must wait');

-- ---------- Lost and found board, and call rooms ----------
reset role;
insert into public.animal_reports (id, reporter_id, kind, species, status, location) values
  ('ac900000-0000-0000-0000-000000000001', 'ac000000-0000-0000-0000-000000000002', 'lost', 'cat', 'submitted', st_setsrid(st_makepoint(90.4, 23.8), 4326)::geography);
select pg_temp.act_as('ac000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.lost_found_board where id = 'ac900000-0000-0000-0000-000000000001'), 1, 'everyone can see other people''s lost posts on the board');
select throws_ok($$ delete from public.lost_found_board where id = 'ac900000-0000-0000-0000-000000000001' $$, '42501', null, 'reports cannot be deleted through the board');
select is(
  (select (public.initiate_call(b.id, 'video')).room_name from public.bookings b where b.owner_id = auth.uid() order by b.id limit 1),
  (select (public.initiate_call(b.id, 'video')).room_name from public.bookings b where b.owner_id = auth.uid() order by b.id limit 1),
  'both sides of a call join the same room');
select unalike((select room_name from public.call_sessions order by created_at desc limit 1),
  '%' || (select left(b.id::text, 8) from public.bookings b where b.owner_id = auth.uid() order by b.id limit 1) || '%', 'the room name does not give away the booking');

-- ---------- Signed-out visitors ----------
reset role;
select is_empty($$
  select p.proname from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype
    and has_function_privilege('anon', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
    and p.proname not in ('is_admin', 'has_role', 'can_manage_location', 'can_manage_booking', 'available_slots',
      'get_vet_schedule', 'online_consult_slots', 'is_location_open', 'nearby_clinics', 'confirm_email_verification',
      -- Used inside row rules; each one answers only about the caller
      'can_see_person', 'can_contact_person', 'can_manage_listing')
$$, 'only public lookups are open to signed-out visitors');

select * from finish();
rollback;
