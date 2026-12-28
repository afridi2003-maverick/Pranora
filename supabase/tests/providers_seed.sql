-- ============================================================
-- MAP-SEED pgTAP tests: providers, provider_locations,
--                       location_hours, location_vets, provider_services
-- Owner: zimia | Branch: zimia | Sprint: S3
-- Run with: pnpm db:test  (or supabase test db locally)
-- ============================================================

begin;

select plan(26);

-- ── 1. Table existence ───────────────────────────────────────

select has_table('public', 'providers',
  'table public.providers exists');

select has_table('public', 'provider_locations',
  'table public.provider_locations exists');

select has_table('public', 'location_hours',
  'table public.location_hours exists');

select has_table('public', 'vets',
  'table public.vets exists');

select has_table('public', 'location_vets',
  'table public.location_vets exists');

select has_table('public', 'provider_services',
  'table public.provider_services exists');

-- ── 2–6. Seeded clinics ─────────────────────────────────────
-- They come from supabase/seed/clinics.sql. `supabase db reset` does not load that file by itself,
-- so these are reported as skipped until it has been run.
create function pg_temp.seed_tests() returns setof text language plpgsql as $tests$
begin
  if not exists (select 1 from public.providers where id = '20000000-0000-0000-0000-000000000001') then
    return next skip('supabase/seed/clinics.sql is not loaded', 20);
    return;
  end if;

  -- ── 2. Provider seed counts ─────────────────────────────────

  return next cmp_ok(
    (select count(*)::int from public.providers),
    '>=',
    7,
    'at least 7 providers seeded'
  );

  return next cmp_ok(
    (select count(*)::int from public.providers where is_government = true),
    '>=',
    3,
    'at least 3 government vet hospitals seeded'
  );

  return next cmp_ok(
    (select count(*)::int from public.providers where is_government = false),
    '>=',
    4,
    'at least 4 private vet clinics seeded'
  );

  -- ── 3. Expected clinics exist ───────────────────────────────

  return next ok(
    exists(select 1 from public.providers where name_en = 'Central Veterinary Hospital (CVH)'),
    'Central Veterinary Hospital (CVH) seeded'
  );

  return next ok(
    exists(select 1 from public.providers where name_en = 'Care Pet Clinic & Hospital'),
    'Care Pet Clinic & Hospital seeded'
  );

  return next ok(
    exists(select 1 from public.providers where name_en = 'Gulshan Animal Hospital'),
    'Gulshan Animal Hospital seeded'
  );

  return next ok(
    exists(select 1 from public.providers where name_en = 'Uttara Pet Care & Surgery Centre'),
    'Uttara Pet Care & Surgery Centre seeded'
  );

  return next ok(
    exists(select 1 from public.providers where name_en = 'PAW Life Care Pet Clinic'),
    'PAW Life Care Pet Clinic seeded'
  );

  return next ok(
    exists(select 1 from public.providers where name_en = 'Upazila Livestock Office & Vet Hospital, Savar'),
    'Savar DLS Hospital seeded'
  );

  return next ok(
    exists(select 1 from public.providers where name_en = 'District Veterinary Hospital, Chattogram'),
    'Chattogram District Hospital seeded'
  );

  -- ── 4. Provider locations and PostGIS points ─────────────────

  return next cmp_ok(
    (select count(*)::int from public.provider_locations),
    '>=',
    7,
    'at least 7 provider locations seeded'
  );

  return next results_eq(
    'select count(*)::int from public.provider_locations where location is null',
    array[0],
    'all provider locations have valid PostGIS geography points'
  );

  return next cmp_ok(
    (select count(*)::int from public.provider_locations where is_24h = true),
    '>=',
    4,
    'at least 4 24/7 clinic locations seeded'
  );

  return next cmp_ok(
    (select count(*)::int from public.provider_locations where has_emergency = true),
    '>=',
    6,
    'at least 6 emergency-ready clinic locations seeded'
  );

  return next cmp_ok(
    (select count(*)::int from public.provider_locations where offers_home_visit = true),
    '>=',
    3,
    'at least 3 clinic locations offering home visits seeded'
  );

  -- ── 5. Licensed Vets & Links ────────────────────────────────

  return next cmp_ok(
    (select count(*)::int from public.vets where bvc_reg_no is not null and verification = 'verified'),
    '>=',
    4,
    'at least 4 verified licensed BVC vets seeded'
  );

  return next ok(
    exists(select 1 from public.vets where bvc_reg_no = 'BVC-2481'),
    'Dr. Md. Tanvir Ahmed (BVC-2481) seeded'
  );

  return next ok(
    exists(select 1 from public.vets where bvc_reg_no = 'BVC-3192'),
    'Dr. Sabrina Yasmin (BVC-3192) seeded'
  );

  return next cmp_ok(
    (select count(*)::int from public.location_vets),
    '>=',
    6,
    'at least 6 clinic-vet associations seeded'
  );

  -- ── 6. Services & Pricing ───────────────────────────────────

  return next cmp_ok(
    (select count(*)::int from public.provider_services where is_active = true),
    '>=',
    15,
    'at least 15 active provider service offerings seeded'
  );
end;
$tests$;

select * from pg_temp.seed_tests();

select * from finish();

rollback;
