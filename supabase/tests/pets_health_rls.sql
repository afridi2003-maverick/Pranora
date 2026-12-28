-- ============================================================
-- pgTAP tests for DB-3: Pets & Health Tables Security & Schema
-- Owner: zihad | Task: DB-3
-- ============================================================

begin;
select plan(24);

-- 1. Verify tables exist
select has_table('public', 'breeds', 'Table breeds exists');
select has_table('public', 'pets', 'Table pets exists');
select has_table('public', 'pet_weights', 'Table pet_weights exists');
select has_table('public', 'pet_ownership_history', 'Table pet_ownership_history exists');
select has_table('public', 'vaccine_templates', 'Table vaccine_templates exists');
select has_table('public', 'vaccinations', 'Table vaccinations exists');
select has_table('public', 'medical_records', 'Table medical_records exists');
select has_table('public', 'prescriptions', 'Table prescriptions exists');
select has_table('public', 'pet_documents', 'Table pet_documents exists');
select has_table('public', 'reminders', 'Table reminders exists');
select has_table('public', 'vets', 'Table vets exists');

-- 2. Verify RLS is active on all tables
select ok((select relrowsecurity from pg_class where oid = 'public.breeds'::regclass), 'RLS is active on breeds');
select ok((select relrowsecurity from pg_class where oid = 'public.pets'::regclass), 'RLS is active on pets');
select ok((select relrowsecurity from pg_class where oid = 'public.pet_weights'::regclass), 'RLS is active on pet_weights');
select ok((select relrowsecurity from pg_class where oid = 'public.pet_ownership_history'::regclass), 'RLS is active on pet_ownership_history');
select ok((select relrowsecurity from pg_class where oid = 'public.vaccine_templates'::regclass), 'RLS is active on vaccine_templates');
select ok((select relrowsecurity from pg_class where oid = 'public.vaccinations'::regclass), 'RLS is active on vaccinations');
select ok((select relrowsecurity from pg_class where oid = 'public.medical_records'::regclass), 'RLS is active on medical_records');
select ok((select relrowsecurity from pg_class where oid = 'public.prescriptions'::regclass), 'RLS is active on prescriptions');
select ok((select relrowsecurity from pg_class where oid = 'public.pet_documents'::regclass), 'RLS is active on pet_documents');
select ok((select relrowsecurity from pg_class where oid = 'public.reminders'::regclass), 'RLS is active on reminders');
select ok((select relrowsecurity from pg_class where oid = 'public.vets'::regclass), 'RLS is active on vets');

-- 3. Verify helper functions exist
select has_function('public', 'register_pet_ownership', array['uuid'], 'register_pet_ownership(uuid) exists');
select has_function('public', 'generate_vaccine_schedule', array['uuid', 'integer'], 'generate_vaccine_schedule(uuid, integer) exists');

select * from finish();
rollback;
