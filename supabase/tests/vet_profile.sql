-- ============================================================
-- A doctor profile follows the vet role, and the vet edits only their own details
-- ============================================================

begin;

select no_plan();

-- Users: 01 vet, 02 second vet with the same number, 03 pet owner, 04 admin, 05 clinic owner
insert into auth.users (id)
  select ('b7000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('b7000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
update public.profiles set full_name = 'Dr One' where id = 'b7000000-0000-0000-0000-000000000001';
insert into public.user_roles (user_id, role, status, licence_number) values
  ('b7000000-0000-0000-0000-000000000001', 'vet', 'pending', ' VP-TEST-1 '),
  ('b7000000-0000-0000-0000-000000000002', 'vet', 'pending', 'vp-test-1'),
  ('b7000000-0000-0000-0000-000000000004', 'admin', 'verified', null),
  ('b7000000-0000-0000-0000-000000000005', 'provider', 'verified', null);
insert into public.providers (id, owner_user_id, type, name_en, phone, verification)
  values ('b7100000-0000-0000-0000-000000000001', 'b7000000-0000-0000-0000-000000000005', 'vet_clinic', 'VP clinic', '+8801711111111', 'verified');
insert into public.provider_locations (id, provider_id, name_en, address_en, location)
  values ('b7200000-0000-0000-0000-000000000001', 'b7100000-0000-0000-0000-000000000001', 'VP clinic', 'Road 1', st_setsrid(st_makepoint(90.38, 23.75), 4326)::geography);

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.set_status(p_user text, p_status text) returns void language sql as $$
  update public.user_roles set status = p_status::public.verification_status where user_id = p_user::uuid and role = 'vet';
$$;
create function pg_temp.save(p_fee numeric, p_online boolean, p_name text default null) returns void language sql as $$
  select public.save_my_vet_profile(p_name, 'DVM', 'Surgery', 5::smallint, p_fee, p_online);
$$;

select is_empty($$ select 1 from public.vets where user_id = 'b7000000-0000-0000-0000-000000000001' $$, 'a waiting vet has no profile');

-- ---------- An admin decides ----------
select pg_temp.act_as('b7000000-0000-0000-0000-000000000004');
select lives_ok($$ select pg_temp.set_status('b7000000-0000-0000-0000-000000000001', 'verified') $$, 'an admin approves the vet');
select results_eq($$ select full_name_en, bvc_reg_no, verification::text from public.vets where user_id = 'b7000000-0000-0000-0000-000000000001' $$,
  $$ values ('Dr One', 'VP-TEST-1', 'verified') $$, 'the profile has the name and number');
select throws_ok($$ select pg_temp.set_status('b7000000-0000-0000-0000-000000000002', 'verified') $$, 'vet_number_taken', 'a number in use cannot be approved twice');
select is((select status::text from public.user_roles where user_id = 'b7000000-0000-0000-0000-000000000002' and role = 'vet'), 'pending', 'and that request keeps waiting');

-- ---------- The vet ----------
select pg_temp.act_as('b7000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.save(500, true, 'ডা. এক') $$, 'the vet saves their details');
select lives_ok($$ select pg_temp.save(600, true, 'অন্য নাম') $$, 'and saves again');
select results_eq($$ select full_name_bn, consultation_fee, bvc_reg_no from public.vets where user_id = auth.uid() $$,
  $$ values ('ডা. এক', 600.00::numeric(10,2), 'VP-TEST-1') $$, 'the fee changes; the name and number do not');
select throws_ok($$ select pg_temp.save(-1, false) $$, 'invalid_fee', 'a fee cannot be negative');
select throws_ok($$ select pg_temp.save(null, true) $$, 'fee_needed_for_online', 'online visits need a fee');
select is_empty($$ update public.vets set bvc_reg_no = 'X' where user_id = auth.uid() returning id $$, 'the vet cannot write the row directly');

-- ---------- Someone else ----------
select pg_temp.act_as('b7000000-0000-0000-0000-000000000003');
select throws_ok($$ select pg_temp.save(100, false) $$, 'not_a_verified_vet', 'a pet owner has no profile to save');
select throws_ok($$ insert into public.location_vets select 'b7200000-0000-0000-0000-000000000001', id from public.vets where bvc_reg_no = 'VP-TEST-1' $$, '42501', null, 'a stranger cannot add a doctor to a clinic');

-- ---------- The clinic owner ----------
select pg_temp.act_as('b7000000-0000-0000-0000-000000000005');
select isnt_empty($$ insert into public.location_vets select 'b7200000-0000-0000-0000-000000000001', id from public.vets where bvc_reg_no = 'VP-TEST-1' returning vet_id $$, 'the owner adds a doctor');
select isnt_empty($$ delete from public.location_vets where location_id = 'b7200000-0000-0000-0000-000000000001' returning vet_id $$, 'the owner removes a doctor');

-- ---------- Suspended, then removed ----------
select pg_temp.act_as('b7000000-0000-0000-0000-000000000004');
select pg_temp.set_status('b7000000-0000-0000-0000-000000000001', 'suspended');
select is((select verification::text from public.vets where user_id = 'b7000000-0000-0000-0000-000000000001'), 'suspended', 'a suspended vet is hidden');
select pg_temp.act_as('b7000000-0000-0000-0000-000000000001');
select throws_ok($$ select pg_temp.save(100, false) $$, 'not_a_verified_vet', 'a suspended vet cannot edit');
select pg_temp.act_as('b7000000-0000-0000-0000-000000000004');
select pg_temp.set_status('b7000000-0000-0000-0000-000000000001', 'verified');
select is((select consultation_fee from public.vets where user_id = 'b7000000-0000-0000-0000-000000000001'), 600.00, 'the details come back with the approval');
delete from public.user_roles where user_id = 'b7000000-0000-0000-0000-000000000001' and role = 'vet';
select is((select verification::text from public.vets where user_id = 'b7000000-0000-0000-0000-000000000001'), 'draft', 'losing the role hides the profile');

-- ---------- Signed out ----------
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true), set_config('role', 'anon', true);
select throws_ok($$ select pg_temp.save(100, false) $$, '42501', null, 'a visitor cannot save a profile');
reset role;

select * from finish();
rollback;
