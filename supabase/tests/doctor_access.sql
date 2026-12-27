-- ============================================================
-- Doctor access: a vet opens only the animals they are treating
-- ============================================================

begin;

select no_plan();

-- Users: 01 pet owner, 02 clinic owner without the vet role, 03 vet employed there, 04 unrelated vet
insert into auth.users (id)
  select ('ad000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('ad000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;

insert into public.user_roles (user_id, role, status) values
  ('ad000000-0000-0000-0000-000000000002', 'provider', 'verified'),
  ('ad000000-0000-0000-0000-000000000003', 'vet', 'verified'),
  ('ad000000-0000-0000-0000-000000000004', 'vet', 'verified')
on conflict do nothing;

insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('ad100000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000002', 'vet_clinic', 'Clinic', '+8801700000001', 'verified');
insert into public.provider_locations (id, provider_id, location) values
  ('ad200000-0000-0000-0000-000000000001', 'ad100000-0000-0000-0000-000000000001', st_setsrid(st_makepoint(90.37, 23.74), 4326));
insert into public.vets (id, user_id, full_name_en, verification) values
  ('ad500000-0000-0000-0000-000000000003', 'ad000000-0000-0000-0000-000000000003', 'Employed vet', 'verified'),
  ('ad500000-0000-0000-0000-000000000004', 'ad000000-0000-0000-0000-000000000004', 'Unrelated vet', 'verified')
-- The verified vet role already made a profile; the tests need these ids
on conflict (user_id) do update set id = excluded.id, full_name_en = excluded.full_name_en;
insert into public.location_vets (location_id, vet_id) values
  ('ad200000-0000-0000-0000-000000000001', 'ad500000-0000-0000-0000-000000000003');

insert into public.services (id, category_id, slug, name_bn, name_en)
  select 99002, min(id), 'ad-test', 'ট', 'T' from public.service_categories;
insert into public.provider_services (id, location_id, service_id, price) values
  ('ad300000-0000-0000-0000-000000000001', 'ad200000-0000-0000-0000-000000000001', 99002, 500);

-- Pet 1 has a visit with the employed vet; pet 2 only a cancelled one
insert into public.pets (id, owner_id, name, species) values
  ('ad600000-0000-0000-0000-000000000001', 'ad000000-0000-0000-0000-000000000001', 'Moti', 'dog'),
  ('ad600000-0000-0000-0000-000000000002', 'ad000000-0000-0000-0000-000000000001', 'Tiger', 'cat');
insert into public.bookings (code, owner_id, pet_id, vet_id, location_id, provider_service_id, type, status, starts_at, price) values
  ('PRN-ADTST1', 'ad000000-0000-0000-0000-000000000001', 'ad600000-0000-0000-0000-000000000001', 'ad500000-0000-0000-0000-000000000003',
   'ad200000-0000-0000-0000-000000000001', 'ad300000-0000-0000-0000-000000000001', 'home_visit', 'confirmed', now() + interval '1 day', 500),
  ('PRN-ADTST2', 'ad000000-0000-0000-0000-000000000001', 'ad600000-0000-0000-0000-000000000002', 'ad500000-0000-0000-0000-000000000003',
   'ad200000-0000-0000-0000-000000000001', 'ad300000-0000-0000-0000-000000000001', 'home_visit', 'cancelled_by_owner', now() + interval '1 day', 500);

-- History written by somebody else
insert into public.medical_records (id, pet_id, vet_id, visit_date, diagnosis, created_by)
  select ('ad700000-0000-0000-0000-00000000000' || n)::uuid, ('ad600000-0000-0000-0000-00000000000' || n)::uuid,
         'ad500000-0000-0000-0000-000000000004', current_date, 'x', 'ad000000-0000-0000-0000-000000000004'
  from generate_series(1, 2) n;
insert into public.prescriptions (medical_record_id, medicine)
  select ('ad700000-0000-0000-0000-00000000000' || n)::uuid, 'm' from generate_series(1, 2) n;
insert into public.vaccinations (pet_id, name, due_date)
  select ('ad600000-0000-0000-0000-00000000000' || n)::uuid, 'Rabies', current_date from generate_series(1, 2) n;
insert into public.online_consultations (owner_user_id, vet_id, chief_complaint, fee_bdt, scheduled_at) values
  ('ad000000-0000-0000-0000-000000000001', 'ad500000-0000-0000-0000-000000000003', 'x', 500, now());
insert into public.provider_earnings_ledger (provider_id, gross_amount, platform_fee, net_amount) values
  ('ad100000-0000-0000-0000-000000000001', 500, 50, 450);

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;

-- ---------- The vet treating pet 1 ----------
select pg_temp.act_as('ad000000-0000-0000-0000-000000000003');
select results_eq($$ select pet_id from public.medical_records $$, $$ values ('ad600000-0000-0000-0000-000000000001'::uuid) $$, 'the treating vet reads this patient''s records, and no other');
select results_eq($$ select pet_id from public.vaccinations $$, $$ values ('ad600000-0000-0000-0000-000000000001'::uuid) $$, 'the treating vet reads this patient''s vaccinations, and no other');
select results_eq($$ select medical_record_id from public.prescriptions $$, $$ values ('ad700000-0000-0000-0000-000000000001'::uuid) $$, 'the treating vet reads this patient''s prescriptions, and no other');
select is((select count(*)::int from public.online_consultations), 1, 'the vet sees online consultations booked with them');
select is_empty($$ update public.medical_records set diagnosis = 'y' returning id $$, 'the treating vet cannot change another vet''s record');
select is_empty($$ select id from public.provider_earnings_ledger $$, 'an employed vet cannot read the clinic''s earnings');
select throws_ok($$ select public.get_provider_earnings_summary('ad100000-0000-0000-0000-000000000001') $$, null, null, 'an employed vet cannot read the clinic''s earnings summary');

-- ---------- A vet who is not treating them ----------
select pg_temp.act_as('ad000000-0000-0000-0000-000000000004');
select ok(not public.can_treat_pet('ad600000-0000-0000-0000-000000000001'), 'an unrelated vet is not treating the patient');
select is_empty($$ select id from public.pets $$, 'an unrelated vet cannot open the patient');
select is_empty($$ select id from public.vaccinations $$, 'an unrelated vet cannot read vaccinations');
select is_empty($$ select id from public.online_consultations $$, 'an unrelated vet cannot see another vet''s consultations');
select is_empty($$ select id from public.bookings $$, 'an unrelated vet cannot see the clinic''s bookings');

-- ---------- A clinic owner who is not a vet ----------
select pg_temp.act_as('ad000000-0000-0000-0000-000000000002');
select is_empty($$ select id from public.medical_records $$, 'a clinic owner who is not a vet cannot read medical records');
select is((select count(*)::int from public.provider_earnings_ledger), 1, 'the clinic owner reads the earnings');

-- ---------- The pet owner ----------
select pg_temp.act_as('ad000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.medical_records), 2, 'the pet owner still reads every record');

reset role;
select * from finish();

rollback;
