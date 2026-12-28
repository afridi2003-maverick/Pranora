begin;
select plan(8);

-- Test 1: Function exists
select has_function(
  'public',
  'register_provider',
  'Function public.register_provider should exist'
);

-- Test 2: Blank name check fails
select set_config('request.jwt.claims', '{"sub": "ef000000-0000-0000-0000-000000000001", "role": "authenticated"}', true);
select throws_matching(
  $$
    select public.register_provider(
      'vet_clinic'::public.provider_type,
      '',
      null,
      '+8801711223344'
    );
  $$,
  'Provider name is required',
  'register_provider should reject empty provider name'
);

-- Test 3: Happy path registration creates provider, location, and role
do $$
declare
  v_user_id uuid := gen_random_uuid();
  v_res jsonb;
begin
  perform set_config('request.jwt.claims', '{}', true);
  -- The profile comes from the trigger on auth.users
  insert into auth.users (id, email, raw_user_meta_data)
  values (v_user_id, 'provider-onboard@pranora.test', '{"full_name": "Vet Owner"}');

  perform set_config('request.jwt.claims', json_build_object('sub', v_user_id::text)::text, true);

  v_res := public.register_provider(
    'vet_clinic'::public.provider_type,
    'Care Pet Hospital',
    'কেয়ার পেট হসপিটাল',
    '+8801711223344',
    'info@carepet.bd',
    'TRAD/DHAKA/2026/001',
    'https://carepet.bd',
    'House 10, Road 5, Dhanmondi, Dhaka',
    'বাড়ি ১০, রোড ৫, ধানমন্ডি, ঢাকা',
    23.7461,
    90.3742,
    null,
    true,
    true,
    false,
    2::smallint,
    '{dog,cat,bird}'::public.species_type[],
    '[]'::jsonb,
    array['https://storage.pranora.com/docs/license1.pdf']
  );
end $$;

select isnt_empty(
  $$ select id from public.providers where name_en = 'Care Pet Hospital' and verification = 'pending' $$,
  'Provider record inserted with pending verification'
);

select isnt_empty(
  $$ select id from public.provider_locations where address_en = 'House 10, Road 5, Dhanmondi, Dhaka' and is_24h = true and has_emergency = true $$,
  'Provider location record inserted with coordinates and emergency flags'
);

select isnt_empty(
  $$ select id from public.provider_documents where doc_type = 'trade_license' $$,
  'Provider document record inserted'
);

-- The app registers through register_provider_with_services
select set_config('request.jwt.claims', '{}', true);
insert into auth.users (id, email) values ('ef000000-0000-0000-0000-000000000002', 'provider-second@pranora.test');
insert into public.user_roles (user_id, role, status) values ('ef000000-0000-0000-0000-000000000002', 'provider', 'verified');
select set_config('request.jwt.claims', '{"sub": "ef000000-0000-0000-0000-000000000002", "role": "authenticated"}', true);

select lives_ok(
  $$ select public.register_provider_with_services(
       '{"type": "pet_shop", "name_en": "Second Shop", "phone": "+8801711223345", "latitude": 23.7, "longitude": 90.4}') $$,
  'a verified provider can register another business'
);
select results_eq(
  $$ select status from public.user_roles where user_id = 'ef000000-0000-0000-0000-000000000002' and role = 'provider' $$,
  $$ values ('verified'::public.verification_status) $$,
  'the earlier approval stays, so the first dashboard stays open'
);
select results_eq(
  $$ select verification from public.providers where name_en = 'Second Shop' $$,
  $$ values ('pending'::public.verification_status) $$,
  'the new business still waits for an admin'
);

select * from finish();
rollback;
