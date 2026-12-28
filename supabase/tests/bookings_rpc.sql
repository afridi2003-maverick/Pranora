-- ============================================================
-- APT-1a pgTAP tests: available_slots, create_booking,
--                    cancel_booking, reschedule_booking
-- Owner: tain | Branch: tain | Sprint: S2
-- ============================================================

begin;

select plan(20);

-- ── 1. Function Existence Checks ──────────────────────────────

select has_function('public', 'available_slots', array['uuid', 'uuid', 'date'],
  'function available_slots(uuid, uuid, date) exists');

select has_function('public', 'create_booking', array[
  'uuid', 'uuid', 'booking_type', 'uuid', 'uuid', 'timestamp with time zone',
  'timestamp with time zone', 'smallint', 'uuid', 'text', 'text[]', 'payment_method'
], 'function create_booking exists with full parameter signature');

select has_function('public', 'cancel_booking', array['uuid', 'text'],
  'function cancel_booking(uuid, text) exists');

select has_function('public', 'reschedule_booking', array[
  'uuid', 'timestamp with time zone', 'timestamp with time zone', 'smallint', 'text'
], 'function reschedule_booking exists');

-- ── 2. Test Fixture Setup ─────────────────────────────────────

-- The next Sunday and Monday at least a week away, so the dates never fall in the past
create temp table _day as
  select d as sunday, d + 1 as monday, d + 7 as closed_sunday, d + 8 as next_monday
  from (select (now() at time zone 'Asia/Dhaka')::date + 14
          - extract(dow from now() at time zone 'Asia/Dhaka')::int as d) x;
create temp table _made (name text primary key, res jsonb);
grant select on _day to authenticated;
grant all on _made to authenticated;

-- The clinic's owner and a customer. Their profiles come from the trigger on auth.users
insert into auth.users (id, email, raw_user_meta_data) values
  ('b0000000-0000-0000-0000-000000000001', 'booking-clinic@pranora.test', '{"full_name": "Booking Test Clinic"}'),
  ('b0000000-0000-0000-0000-000000000002', 'booking-client@pranora.test', '{"full_name": "Booking Test Client"}');

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

-- Test Provider
insert into public.providers (
  id, owner_user_id, type, name_en, phone, verification
) values (
  'b1111111-0000-0000-0000-000000000001',
  'b0000000-0000-0000-0000-000000000001',
  'vet_clinic',
  'Central Dhaka Pet Care',
  '+8801700000099',
  'verified'
) on conflict (id) do nothing;

-- Test Location
insert into public.provider_locations (
  id, provider_id, name_en, location, is_24h, cancel_cutoff_hours, is_active
) values (
  'b2222222-0000-0000-0000-000000000001',
  'b1111111-0000-0000-0000-000000000001',
  'Dhanmondi Central',
  st_setsrid(st_makepoint(90.3750, 23.7450), 4326),
  false,
  2,
  true
) on conflict (id) do nothing;

-- Test Vet
insert into public.vets (
  id, full_name_en, bvc_reg_no, verification
) values (
  'b3333333-0000-0000-0000-000000000001',
  'Dr. Tain Test Vet',
  'BVC-TEST-999',
  'verified'
) on conflict (id) do nothing;

-- Link vet to location
insert into public.location_vets (location_id, vet_id)
values (
  'b2222222-0000-0000-0000-000000000001',
  'b3333333-0000-0000-0000-000000000001'
) on conflict do nothing;

-- Ensure base catalog service exists
insert into public.services (id, slug, name_bn, name_en, category_id, is_active)
values (99, 'test-general-checkup', 'সাধারণ পরীক্ষা', 'General Checkup', 1, true)
on conflict (id) do nothing;

-- Test Provider Service
insert into public.provider_services (
  id, location_id, service_id, price, duration_min, is_active
) values (
  'b4444444-0000-0000-0000-000000000001',
  'b2222222-0000-0000-0000-000000000001',
  99,
  500.00,
  20,
  true
) on conflict (id) do nothing;

-- Rule 1: Slot schedule on Sundays (weekday 0: 09:00 to 12:00, 20-min slots, cap 1)
insert into public.availability_rules (
  id, location_id, vet_id, weekday, start_time, end_time, mode, slot_minutes, capacity
) values (
  'b5555555-0000-0000-0000-000000000001',
  'b2222222-0000-0000-0000-000000000001',
  'b3333333-0000-0000-0000-000000000001',
  0,
  '09:00:00',
  '12:00:00',
  'slot',
  20,
  1
) on conflict (id) do nothing;

-- Rule 2: Serial schedule on Mondays (weekday 1: 17:00 to 20:00, max 20 serials)
insert into public.availability_rules (
  id, location_id, vet_id, weekday, start_time, end_time, mode, max_serials
) values (
  'b5555555-0000-0000-0000-000000000002',
  'b2222222-0000-0000-0000-000000000001',
  'b3333333-0000-0000-0000-000000000001',
  1,
  '17:00:00',
  '20:00:00',
  'serial',
  20
) on conflict (id) do nothing;

-- Exception: closed on the Sunday after
insert into public.availability_exceptions (
  location_id, vet_id, date, is_closed, note
)
select
  'b2222222-0000-0000-0000-000000000001',
  'b3333333-0000-0000-0000-000000000001',
  closed_sunday,
  true,
  'Special Holiday'
from _day;

-- ── 3. available_slots Execution Tests ────────────────────────

-- Test 5: Exception closure check
select is(
  (public.available_slots(
    'b2222222-0000-0000-0000-000000000001',
    'b3333333-0000-0000-0000-000000000001',
    (select closed_sunday from _day)
  )->>'isClosed')::boolean,
  true,
  'available_slots returns isClosed = true for dates with closure exception'
);

-- Test 6: Slot mode generation on regular Sunday 
select is(
  (public.available_slots(
    'b2222222-0000-0000-0000-000000000001',
    'b3333333-0000-0000-0000-000000000001',
    (select sunday from _day)
  )->>'mode'),
  'slot',
  'available_slots returns mode = slot for slot rule'
);

-- Test 7: Slot count generated (9:00 to 12:00 in 20-min chunks = 9 slots)
select is(
  jsonb_array_length(public.available_slots(
    'b2222222-0000-0000-0000-000000000001',
    'b3333333-0000-0000-0000-000000000001',
    (select sunday from _day)
  )->'slots'),
  9,
  'available_slots generates 9 twenty-minute slots between 09:00 and 12:00'
);

-- Test 8: Serial mode generation on Monday 
select is(
  (public.available_slots(
    'b2222222-0000-0000-0000-000000000001',
    'b3333333-0000-0000-0000-000000000001',
    (select monday from _day)
  )->>'mode'),
  'serial',
  'available_slots returns mode = serial for serial rule'
);

-- Test 9: Initial next available serial is 1
select is(
  (public.available_slots(
    'b2222222-0000-0000-0000-000000000001',
    'b3333333-0000-0000-0000-000000000001',
    (select monday from _day)
  )->>'nextAvailableSerial')::int,
  1,
  'available_slots reports nextAvailableSerial = 1 when no serials are booked'
);

-- ── 4. create_booking Execution Tests, as the customer ────────
select pg_temp.act_as('b0000000-0000-0000-0000-000000000002');

insert into _made select 'slot', public.create_booking(
  p_location_id := 'b2222222-0000-0000-0000-000000000001',
  p_provider_service_id := 'b4444444-0000-0000-0000-000000000001',
  p_type := 'slot'::booking_type,
  p_vet_id := 'b3333333-0000-0000-0000-000000000001',
  p_starts_at := (sunday + time '09:00') at time zone 'Asia/Dhaka',
  p_problem_note := 'Vaccination checkup'
) from _day;

select ok((select res->>'code' like 'PRN-%' from _made where name = 'slot'),
  'create_booking generates short booking code with PRN- prefix');

select is((select res->>'status' from _made where name = 'slot'), 'pending',
  'create_booking returns status pending');

select results_eq(
  $$ select owner_id, price from public.bookings where id = (select (res->>'bookingId')::uuid from _made where name = 'slot') $$,
  $$ values ('b0000000-0000-0000-0000-000000000002'::uuid, 500.00::numeric) $$,
  'the booking belongs to the caller, at the price of the clinic''s service');

select is(
  (select (elem->>'remainingCapacity')::int
   from _day, jsonb_array_elements(public.available_slots(
     'b2222222-0000-0000-0000-000000000001', 'b3333333-0000-0000-0000-000000000001', sunday)->'slots') as elem
   where (elem->>'startsAt')::timestamptz = (sunday + time '09:00') at time zone 'Asia/Dhaka'),
  0,
  'available_slots reflects decremented remainingCapacity after booking');

select throws_ok(
  $$ select public.create_booking(
       p_location_id := 'b2222222-0000-0000-0000-000000000001',
       p_provider_service_id := 'b4444444-0000-0000-0000-000000000001',
       p_type := 'slot'::booking_type,
       p_vet_id := 'b3333333-0000-0000-0000-000000000001',
       p_starts_at := (sunday + time '09:00') at time zone 'Asia/Dhaka') from _day $$,
  'Selected slot is no longer available',
  'a full slot cannot be booked again');

select throws_ok(
  $$ select public.create_booking(
       p_location_id := 'b2222222-0000-0000-0000-000000000001',
       p_provider_service_id := 'b4444444-0000-0000-0000-000000000001',
       p_type := 'slot'::booking_type,
       p_vet_id := 'b3333333-0000-0000-0000-000000000001',
       p_starts_at := (closed_sunday + time '09:00') at time zone 'Asia/Dhaka') from _day $$,
  'Provider is closed on the selected date',
  'a closed day cannot be booked');

insert into _made select 'serial 1', public.create_booking(
  p_location_id := 'b2222222-0000-0000-0000-000000000001',
  p_provider_service_id := 'b4444444-0000-0000-0000-000000000001',
  p_type := 'serial'::booking_type,
  p_vet_id := 'b3333333-0000-0000-0000-000000000001',
  p_starts_at := (monday + time '17:00') at time zone 'Asia/Dhaka'
) from _day;
insert into _made select 'serial 2', public.create_booking(
  p_location_id := 'b2222222-0000-0000-0000-000000000001',
  p_provider_service_id := 'b4444444-0000-0000-0000-000000000001',
  p_type := 'serial'::booking_type,
  p_vet_id := 'b3333333-0000-0000-0000-000000000001',
  p_starts_at := (monday + time '17:00') at time zone 'Asia/Dhaka'
) from _day;

select is((select (res->>'serialNo')::int from _made where name = 'serial 1'), 1,
  'create_booking auto-assigns serialNo = 1 for first serial booking in session');
select is((select (res->>'serialNo')::int from _made where name = 'serial 2'), 2,
  'create_booking auto-assigns serialNo = 2 for second serial booking in session');

-- ── 5. cancel_booking & reschedule_booking Execution Tests ────
select is(
  (select (public.cancel_booking((res->>'bookingId')::uuid, 'Client requested cancellation')->>'success')::boolean
   from _made where name = 'slot'),
  true,
  'cancel_booking executes successfully and returns success = true');

select is(
  (select (public.reschedule_booking((res->>'bookingId')::uuid,
     (next_monday + time '17:00') at time zone 'Asia/Dhaka', null, 1::smallint, 'Rescheduling appointment')->>'success')::boolean
   from _made, _day where name = 'serial 1'),
  true,
  'reschedule_booking executes successfully and returns success = true');

-- Someone else's booking
select pg_temp.act_as('b0000000-0000-0000-0000-000000000009');
select throws_ok(
  format('select public.cancel_booking(%L, %L)', (select res->>'bookingId' from _made where name = 'serial 2'), 'x'),
  'Not authorized to cancel this booking',
  'a stranger cannot cancel the booking');

select * from finish();

rollback;
