-- ============================================================
-- MAP P3 pgTAP tests: nearby_responders (responder map layer)
--
-- The RPC must: exist with the expected signature, be closed to anon, and
-- return ONLY grid-snapped (~1 km) approximate coordinates for verified,
-- available rescuers — never the exact base_location, and never unavailable or
-- unverified rescuers.
-- ============================================================

begin;

select no_plan();

-- Users: 1 reporter/caller, 2 verified+available rescuer, 3 verified+unavailable,
-- 4 rescuer applicant (pending), 5 plain signed-in user
insert into auth.users (id)
  select ('ad000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;
insert into public.profiles (id, full_name)
  select ('ad000000-0000-0000-0000-00000000000' || n)::uuid, 'Rescuer ' || n from generate_series(1, 5) n
on conflict (id) do nothing;

insert into public.user_roles (user_id, role, status) values
  ('ad000000-0000-0000-0000-000000000002', 'rescuer', 'verified'),
  ('ad000000-0000-0000-0000-000000000003', 'rescuer', 'verified'),
  ('ad000000-0000-0000-0000-000000000004', 'rescuer', 'pending')
on conflict do nothing;

-- All three profiles sit near the same point; only #2 is verified AND available.
insert into public.rescuer_profiles (user_id, base_location, radius_km, species, is_available) values
  ('ad000000-0000-0000-0000-000000000002', st_setsrid(st_makepoint(90.41234, 23.71234), 4326), 5, '{dog,cat}', true),
  ('ad000000-0000-0000-0000-000000000003', st_setsrid(st_makepoint(90.41250, 23.71250), 4326), 5, '{dog,cat}', false),
  ('ad000000-0000-0000-0000-000000000004', st_setsrid(st_makepoint(90.41260, 23.71260), 4326), 5, '{dog,cat}', true)
on conflict (user_id) do nothing;

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('role', 'authenticated', true);
$$;

-- ── 1. Signature + access ──────────────────────────────────────
select has_function('public', 'nearby_responders',
  array['double precision', 'double precision', 'integer', 'public.species_type'],
  'function public.nearby_responders exists');

select ok(
  not has_function_privilege('anon', 'public.nearby_responders(double precision, double precision, integer, public.species_type)', 'execute'),
  'signed-out visitors cannot query responder locations'
);

-- ── 2. A plain authenticated caller sees only verified + available ──
select pg_temp.act_as('ad000000-0000-0000-0000-000000000005');

select is(
  (select count(*)::int from public.nearby_responders(23.71, 90.41, 5000, null)),
  1,
  'only the verified, available rescuer is returned'
);

select is(
  (select rescuer_id from public.nearby_responders(23.71, 90.41, 5000, null)),
  'ad000000-0000-0000-0000-000000000002'::uuid,
  'the returned responder is the verified available one'
);

-- ── 3. Location is snapped to the ~1 km grid, not exact ─────────
select is(
  (select round(approx_lat::numeric, 6) from public.nearby_responders(23.71, 90.41, 5000, null)),
  23.710000,
  'approx_lat is snapped to the 0.01 grid'
);

select is(
  (select round(approx_lng::numeric, 6) from public.nearby_responders(23.71, 90.41, 5000, null)),
  90.410000,
  'approx_lng is snapped to the 0.01 grid'
);

select ok(
  (select round(approx_lat::numeric, 5) from public.nearby_responders(23.71, 90.41, 5000, null)) <> 23.71234,
  'the exact base_location latitude is never returned'
);

-- The exact place is about 360 m from the rounded one, so a 100 m search tells them apart
select is(
  (select count(*)::int from public.nearby_responders(23.71, 90.41, 100, null)),
  1,
  'a small search around the rounded place finds the rescuer'
);
select is(
  (select count(*)::int from public.nearby_responders(23.71234, 90.41234, 100, null)),
  0,
  'a small search around the exact place does not'
);

-- ── 4. The exact base_location stays hidden on the table (RLS) ──
select is_empty(
  $$ select base_location from public.rescuer_profiles where user_id = 'ad000000-0000-0000-0000-000000000002' $$,
  'a non-owner cannot read the exact base_location row'
);

-- ── 5. Species filter is honoured ───────────────────────────────
select is(
  (select count(*)::int from public.nearby_responders(23.71, 90.41, 5000, 'bird')),
  0,
  'a species the responder does not cover excludes them'
);

reset role;
select * from finish();

rollback;
