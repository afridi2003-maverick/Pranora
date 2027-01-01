-- ============================================================
-- The prescription of an online consultation is written during its call
-- ============================================================

begin;

select no_plan();

-- Users: 01 the vet, 02 another vet, 03 the owner
insert into auth.users (id)
  select ('c3000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.profiles (id)
  select ('c3000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n
on conflict (id) do nothing;
insert into public.user_roles (user_id, role, status) values
  ('c3000000-0000-0000-0000-000000000001', 'vet', 'verified'),
  ('c3000000-0000-0000-0000-000000000002', 'vet', 'verified')
on conflict (user_id, role) do update set status = 'verified';
insert into public.vets (id, user_id, full_name_en, bvc_reg_no, verification) values
  ('c3100000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000001', 'Dr One', 'BVC-RX-1', 'verified'),
  ('c3100000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000002', 'Dr Two', 'BVC-RX-2', 'verified')
on conflict (user_id) do update set id = excluded.id, verification = 'verified';
insert into public.pets (id, owner_id, name, species) values
  ('c3200000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000003', 'Moti', 'dog');

-- 1 is accepted, 2 is in the call, 3 is finished
insert into public.online_consultations (id, owner_user_id, vet_id, pet_id, chief_complaint, fee_bdt, scheduled_at, status)
  select ('c3300000-0000-0000-0000-00000000000' || n)::uuid, 'c3000000-0000-0000-0000-000000000003',
         'c3100000-0000-0000-0000-000000000001', 'c3200000-0000-0000-0000-000000000001', 'Not eating', 500,
         now() + make_interval(mins => n), (array['confirmed', 'in_call', 'completed'])[n]
  from generate_series(1, 3) n;

create function pg_temp.act_as(n int) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', 'c3000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', 'c3000000-0000-0000-0000-00000000000' || n, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;
/** Writes record r for consultation c (none when null), signed by vet n. */
create function pg_temp.record(r int, c int, n int) returns void language sql as $$
  insert into public.medical_records (id, pet_id, consultation_id, vet_id, diagnosis, created_by)
  values (('c3400000-0000-0000-0000-00000000000' || r)::uuid, 'c3200000-0000-0000-0000-000000000001',
          ('c3300000-0000-0000-0000-00000000000' || c)::uuid, ('c3100000-0000-0000-0000-00000000000' || n)::uuid,
          'Upset stomach', ('c3000000-0000-0000-0000-00000000000' || n)::uuid);
$$;
create function pg_temp.medicine(r int) returns void language sql as $$
  insert into public.prescriptions (medical_record_id, medicine, dosage)
  values (('c3400000-0000-0000-0000-00000000000' || r)::uuid, 'ORS', '1 sachet');
$$;
grant execute on all functions in schema pg_temp to authenticated;

select function_privs_are('public', 'is_consult_in_call', array['uuid', 'uuid'], 'anon', '{}'::text[], 'not for signed-out visitors');
select function_privs_are('public', 'can_prescribe_for_record', array['uuid'], 'anon', '{}'::text[], 'not for signed-out visitors');

-- ---------- Not before or after the call, and only its own vet ----------
select pg_temp.act_as(1);
select throws_ok('select pg_temp.record(1, 1, 1)', '42501', null, 'not before the call');
select throws_ok('select pg_temp.record(3, 3, 1)', '42501', null, 'not after the call');
select pg_temp.act_as(2);
select throws_ok('select pg_temp.record(2, 2, 2)', '42501', null, 'not another vet');
select pg_temp.act_as(3);
select throws_ok('select pg_temp.record(2, 2, 1)', '42501', null, 'not the owner');

-- ---------- During the call ----------
select pg_temp.act_as(1);
select lives_ok('select pg_temp.record(2, 2, 1)', 'the vet writes during the call');
select lives_ok('select pg_temp.medicine(2)', 'and issues the medicines');
select throws_ok('select pg_temp.medicine(2)', '42501', null, 'once issued, nothing is added');

-- ---------- Leaving the consultation out does not help ----------
select lives_ok('select pg_temp.record(4, null, 1)', 'a note without medicines is still allowed');
select throws_ok('select pg_temp.medicine(4)', '42501', null, 'but not medicines, without a booked visit');

-- ---------- Afterwards ----------
select lives_ok('select pg_temp.record(5, 2, 1)', 'a record started during the call');
reset role;
update public.online_consultations set status = 'completed' where id = 'c3300000-0000-0000-0000-000000000002';
select pg_temp.act_as(1);
select throws_ok('select pg_temp.medicine(5)', '42501', null, 'gets no medicines once the call is finished');
select is((select count(*)::int from public.prescriptions p join public.medical_records r on r.id = p.medical_record_id
  where r.consultation_id = 'c3300000-0000-0000-0000-000000000002'), 1, 'the vet still reads the prescription');
select pg_temp.act_as(3);
select is((select count(*)::int from public.prescriptions p join public.medical_records r on r.id = p.medical_record_id
  where r.consultation_id = 'c3300000-0000-0000-0000-000000000002'), 1, 'and so does the owner');

select * from finish();
rollback;
