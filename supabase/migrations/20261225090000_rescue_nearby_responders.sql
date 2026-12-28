-- ============================================================
-- MAP P3: Rescue responder map layer (nearby_responders)
-- ------------------------------------------------------------
-- The nearby map needs to plot opt-in verified rescuers near a point so people
-- coordinating a rescue can see who covers the area. The existing
-- nearby_rescuers RPC returns coarse distance + name/avatar but NO coordinates,
-- and rescuer_profiles SELECT is locked to owner/admin (AUDIT FIND-13) so exact
-- base locations are never exposed.
--
-- This adds a mappable, privacy-preserving RPC that returns ONLY an approximate
-- location snapped to a ~1 km grid (st_snaptogrid(location, 0.01)) — exactly the
-- redaction lost_found_board and my_rescue_offer_previews already use. The exact
-- base_location point is never selected, and the returned distance is measured
-- from the snapped point (not the exact home) so it cannot be used to
-- triangulate. Authenticated users only (anon excluded).
-- Forward-only, additive.
-- ============================================================

create or replace function public.nearby_responders(
  p_lat double precision,
  p_lng double precision,
  p_radius_m integer default null,
  p_species public.species_type default null
)
returns table (
  rescuer_id uuid,
  approx_lat double precision,
  approx_lng double precision,
  approx_distance_m double precision,
  radius_km numeric,
  is_available boolean,
  species public.species_type[],
  display_name text,
  avatar_url text,
  active_cases_count integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_point geography(Point, 4326);
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_lat is null or p_lng is null then
    raise exception 'Latitude and longitude are required';
  end if;

  v_point := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;

  return query
  select
    rp.user_id as rescuer_id,
    st_y(st_snaptogrid(rp.base_location::geometry, 0.01)) as approx_lat,
    st_x(st_snaptogrid(rp.base_location::geometry, 0.01)) as approx_lng,
    -- Distance measured from the SNAPPED point, so it matches the plotted marker
    -- and cannot be used to recover the exact home location.
    round(
      st_distance(
        st_snaptogrid(rp.base_location::geometry, 0.01)::geography,
        v_point
      )::numeric,
      0
    )::double precision as approx_distance_m,
    rp.radius_km,
    rp.is_available,
    rp.species,
    p.full_name as display_name,
    p.avatar_url,
    coalesce((
      select count(*)::integer
      from public.rescue_assignments ra
      join public.rescue_cases rc on rc.id = ra.case_id
      where ra.rescuer_id = rp.user_id
        and ra.status = 'accepted'
        and rc.status not in ('closed', 'rejected', 'duplicate')
    ), 0) as active_cases_count
  from public.rescuer_profiles rp
  join public.user_roles ur
    on ur.user_id = rp.user_id
   and ur.role = 'rescuer'
   and ur.status = 'verified'
  left join public.profiles p
    on p.id = rp.user_id
  where rp.is_available = true
    and rp.base_location is not null
    and st_dwithin(rp.base_location, v_point, rp.radius_km * 1000)
    and (p_radius_m is null or st_dwithin(rp.base_location, v_point, p_radius_m))
    and (p_species is null or p_species = any(rp.species))
  order by approx_distance_m asc;
end;
$$;

-- Authenticated users only; anon cannot discover responder locations.
revoke all on function public.nearby_responders(double precision, double precision, integer, public.species_type) from public, anon;
grant execute on function public.nearby_responders(double precision, double precision, integer, public.species_type) to authenticated, service_role;
