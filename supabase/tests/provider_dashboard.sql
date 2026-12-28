-- pgTAP tests for PRV-2: Provider Dashboard (today's bookings and serial queue)
-- A clinic sees its own bookings, another clinic sees none of them, a customer only their own.
begin;

select plan(8);

-- Two clinic owners and two customers. Their profiles come from the trigger on auth.users
insert into auth.users (id, email)
  select ('ed000000-0000-0000-0000-00000000000' || n)::uuid, 'dash' || n || '@pranora.test' from generate_series(1, 4) n;
insert into public.providers (id, owner_user_id, type, name_en, phone, verification)
  select ('ed100000-0000-0000-0000-00000000000' || n)::uuid, ('ed000000-0000-0000-0000-00000000000' || n)::uuid,
         'vet_clinic', 'Dashboard Clinic ' || n, '+8801700000001', 'verified'
  from generate_series(1, 2) n;
insert into public.provider_locations (id, provider_id, name_en, location)
  select ('ed200000-0000-0000-0000-00000000000' || n)::uuid, ('ed100000-0000-0000-0000-00000000000' || n)::uuid,
         'Branch', st_setsrid(st_makepoint(90.4, 23.8), 4326)
  from generate_series(1, 2) n;
insert into public.provider_services (id, location_id, service_id, price)
  select ('ed300000-0000-0000-0000-00000000000' || n)::uuid, ('ed200000-0000-0000-0000-00000000000' || n)::uuid,
         (select id from public.services where slug = 'clinic_visit'), 500
  from generate_series(1, 2) n;

-- Clinic 1 has three serials today, in mixed order, and one visit. Clinic 2 has one visit.
insert into public.bookings (code, owner_id, location_id, provider_service_id, type, status, starts_at, serial_no)
values
  ('PRN-DSH001', 'ed000000-0000-0000-0000-000000000003', 'ed200000-0000-0000-0000-000000000001', 'ed300000-0000-0000-0000-000000000001', 'serial', 'pending', now(), 3),
  ('PRN-DSH002', 'ed000000-0000-0000-0000-000000000004', 'ed200000-0000-0000-0000-000000000001', 'ed300000-0000-0000-0000-000000000001', 'serial', 'in_progress', now(), 1),
  ('PRN-DSH003', 'ed000000-0000-0000-0000-000000000004', 'ed200000-0000-0000-0000-000000000001', 'ed300000-0000-0000-0000-000000000001', 'serial', 'confirmed', now(), 2),
  ('PRN-DSH004', 'ed000000-0000-0000-0000-000000000003', 'ed200000-0000-0000-0000-000000000001', 'ed300000-0000-0000-0000-000000000001', 'slot', 'pending', now(), null),
  ('PRN-DSH005', 'ed000000-0000-0000-0000-000000000003', 'ed200000-0000-0000-0000-000000000002', 'ed300000-0000-0000-0000-000000000002', 'slot', 'pending', now(), null);

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

-- ---------- Clinic 1 ----------
select pg_temp.act_as('ed000000-0000-0000-0000-000000000001');
select set_eq($$ select code from public.bookings $$,
  array['PRN-DSH001', 'PRN-DSH002', 'PRN-DSH003', 'PRN-DSH004'], 'a clinic reads its own bookings, and no other');
select results_eq($$ select code from public.bookings where type = 'serial' order by serial_no $$,
  array['PRN-DSH002', 'PRN-DSH003', 'PRN-DSH001'], 'the serial queue comes in serial order');
select is((select count(*)::int from public.bookings where status = 'pending'), 2, 'the pending count covers this clinic only');
select lives_ok($$ select public.update_booking_status(
  (select id from public.bookings where code = 'PRN-DSH001'), 'confirmed'::booking_status) $$, 'the clinic confirms its booking');

-- ---------- Clinic 2 ----------
select pg_temp.act_as('ed000000-0000-0000-0000-000000000002');
select results_eq($$ select code from public.bookings $$, array['PRN-DSH005'], 'another clinic reads none of them');

-- ---------- Customer ----------
select pg_temp.act_as('ed000000-0000-0000-0000-000000000004');
select set_eq($$ select code from public.bookings $$, array['PRN-DSH002', 'PRN-DSH003'], 'a customer reads only their own bookings');
select throws_ok($$ select public.update_booking_status(
  (select id from public.bookings where code = 'PRN-DSH003'), 'completed'::booking_status) $$,
  'Not authorized to update booking status to completed', 'a customer cannot complete a booking');

-- ---------- Visitor ----------
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true);
set local role anon;
select is_empty($$ select 1 from public.bookings $$, 'a visitor reads no bookings');

reset role;
select * from finish();

rollback;
