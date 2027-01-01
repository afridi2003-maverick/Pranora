-- ============================================================
-- Licence numbers, applying again, private documents and issued prescriptions
-- ============================================================

begin;

select no_plan();

-- Users: 01 vet, 02 pet owner who was rejected as a rescuer, 03 stranger, 04 admin
insert into auth.users (id)
  select ('af000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('af000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 4) n
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status) values
  ('af000000-0000-0000-0000-000000000001', 'vet', 'verified'),
  ('af000000-0000-0000-0000-000000000002', 'rescuer', 'rejected'),
  ('af000000-0000-0000-0000-000000000002', 'shelter', 'suspended'),
  ('af000000-0000-0000-0000-000000000004', 'admin', 'verified');

update public.user_roles set review_note = 'Old reason' where user_id = 'af000000-0000-0000-0000-000000000002' and role = 'rescuer';

insert into public.vets (id, user_id, full_name_en, bvc_reg_no)
  values ('af100000-0000-0000-0000-000000000001', 'af000000-0000-0000-0000-000000000001', 'Dr Test', 'BVC-TEST-1')
  -- The verified vet role already made a profile; the tests need this id
  on conflict (user_id) do update set id = excluded.id, bvc_reg_no = excluded.bvc_reg_no;
insert into public.pets (id, owner_id, name, species)
  values ('af200000-0000-0000-0000-000000000001', 'af000000-0000-0000-0000-000000000002', 'Tom', 'cat');
-- The call is on: medicines for an online patient can be issued only then
insert into public.online_consultations (id, owner_user_id, pet_id, vet_id, status, chief_complaint, fee_bdt, scheduled_at)
  values ('af400000-0000-0000-0000-000000000001', 'af000000-0000-0000-0000-000000000002', 'af200000-0000-0000-0000-000000000001', 'af100000-0000-0000-0000-000000000001', 'in_call', 'x', 500, now());

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;

create function pg_temp.add_record(p_id text) returns void language sql as $$
  insert into public.medical_records (id, pet_id, consultation_id, vet_id, visit_date, diagnosis, created_by)
  values (p_id::uuid, 'af200000-0000-0000-0000-000000000001', 'af400000-0000-0000-0000-000000000001', 'af100000-0000-0000-0000-000000000001', current_date, 'Fever', auth.uid());
$$;

-- ---------- The vet ----------
select pg_temp.act_as('af000000-0000-0000-0000-000000000001');
select lives_ok($$ select pg_temp.add_record('af300000-0000-0000-0000-000000000001') $$, 'a vet adds a record');
select isnt_empty($$ update public.medical_records set notes = 'x' where id = 'af300000-0000-0000-0000-000000000001' returning id $$, 'a record can be changed before medicines are issued');
select lives_ok($$ insert into public.prescriptions (medical_record_id, medicine) values
  ('af300000-0000-0000-0000-000000000001', 'A'), ('af300000-0000-0000-0000-000000000001', 'B') $$, 'a vet issues several medicines at once');
select throws_ok($$ insert into public.prescriptions (medical_record_id, medicine) values ('af300000-0000-0000-0000-000000000001', 'C') $$, '42501', null, 'no medicine can be added after issue');
select is_empty($$ update public.prescriptions set medicine = 'x' returning id $$, 'an issued medicine cannot be changed');
select is_empty($$ delete from public.prescriptions returning id $$, 'an issued medicine cannot be deleted');
select is_empty($$ update public.medical_records set diagnosis = 'x' returning id $$, 'an issued record cannot be changed');
select is_empty($$ delete from public.medical_records returning id $$, 'an issued record cannot be deleted');
select is((select count(*)::int from public.prescriptions), 2, 'the vet still reads the prescription');
select lives_ok($$ select pg_temp.add_record('af300000-0000-0000-0000-000000000002') $$, 'a vet adds another record');
select isnt_empty($$ delete from public.medical_records where id = 'af300000-0000-0000-0000-000000000002' returning id $$, 'a record without medicines can be removed');

-- ---------- The pet owner, rejected as a rescuer ----------
select pg_temp.act_as('af000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.prescriptions), 2, 'the pet owner reads the prescription');
select lives_ok($$ select public.reapply_for_role('rescuer', ' NID-12345 ') $$, 'a rejected person applies again');
select results_eq($$ select status::text, licence_number from public.user_roles where role = 'rescuer' $$, $$ values ('pending', 'NID-12345') $$, 'the request waits again with the new number');
select throws_ok($$ select public.reapply_for_role('rescuer') $$, 'nothing_to_reapply', 'a waiting request cannot be sent twice');
select throws_ok($$ select public.reapply_for_role('shelter') $$, 'nothing_to_reapply', 'a suspended role cannot be asked for again');
select throws_ok($$ select public.reapply_for_role('admin') $$, 'nothing_to_reapply', 'nobody applies for admin');
select is_empty($$ update public.user_roles set status = 'verified' where role = 'rescuer' returning role $$, 'nobody approves themselves');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('documents', 'af000000-0000-0000-0000-000000000002/a.pdf') $$, 'a person adds a document in their own folder');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('documents', 'af000000-0000-0000-0000-000000000003/a.pdf') $$, '42501', null, 'a person cannot add to another folder');
select is((select count(*)::int from storage.objects where bucket_id = 'documents'), 1, 'a person reads their own document');

-- ---------- A stranger ----------
select pg_temp.act_as('af000000-0000-0000-0000-000000000003');
select is_empty($$ select id from public.prescriptions $$, 'a stranger cannot read the prescription');
select is_empty($$ select id from storage.objects where bucket_id = 'documents' $$, 'a stranger cannot read the document');
select throws_ok($$ select public.reapply_for_role('rescuer') $$, 'nothing_to_reapply', 'a stranger has nothing to apply for again');
select lives_ok($$ insert into public.user_roles (user_id, role, status, licence_number) values ('af000000-0000-0000-0000-000000000003', 'vet', 'pending', 'BVC-22') $$, 'a person applies with a number');
select is_empty($$ select user_id from public.user_roles where user_id <> auth.uid() $$, 'nobody sees another person''s number');

-- ---------- An admin ----------
select pg_temp.act_as('af000000-0000-0000-0000-000000000004');
select isnt_empty($$ select id from storage.objects where bucket_id = 'documents' $$, 'an admin reads the document');
select is((select licence_number from public.user_roles where user_id = 'af000000-0000-0000-0000-000000000003' and role = 'vet'), 'BVC-22', 'an admin sees the number');

update public.user_roles set status = 'rejected' where user_id = 'af000000-0000-0000-0000-000000000002' and role = 'rescuer';
reset role;
select is((select count(*)::int from public.notifications where user_id = 'af000000-0000-0000-0000-000000000002'), 1, 'one decision sends one notice');
select is((select review_note from public.user_roles where user_id = 'af000000-0000-0000-0000-000000000002' and role = 'rescuer'), null, 'the old reason is gone after applying again');

-- ---------- Signed out ----------
select set_config('request.jwt.claims', '', true), set_config('request.jwt.claim.sub', '', true), set_config('role', 'anon', true);
select throws_ok($$ select public.reapply_for_role('rescuer') $$, '42501', null, 'a visitor cannot apply');
select throws_ok($$ insert into storage.objects (bucket_id, name) values ('documents', 'af000000-0000-0000-0000-000000000002/b.pdf') $$, '42501', null, 'a visitor cannot add a document');
select is_empty($$ select id from storage.objects where bucket_id = 'documents' $$, 'a visitor sees no documents');
reset role;
select is((select public from storage.buckets where id = 'documents'), false, 'the bucket is private');

select * from finish();
rollback;
