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

reset role;
select * from finish();
rollback;
