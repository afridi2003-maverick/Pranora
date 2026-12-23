-- Bug fix: register_shelter referenced non-existent provider_locations columns (FIND-24)
-- provider_locations has no division_id/district_id; it stores upazila_id and a
-- geography point. Drop the bad columns from the insert. Forward-only.

CREATE OR REPLACE FUNCTION public.register_shelter(p_name text, p_name_bn text DEFAULT NULL::text, p_phone text DEFAULT NULL::text, p_email text DEFAULT NULL::text, p_address text DEFAULT NULL::text, p_address_bn text DEFAULT NULL::text, p_division_id integer DEFAULT NULL::integer, p_district_id integer DEFAULT NULL::integer, p_upazila_id integer DEFAULT NULL::integer, p_lat double precision DEFAULT 23.7465, p_lng double precision DEFAULT 90.3752, p_capacity integer DEFAULT 50, p_supported_species species_type[] DEFAULT ARRAY['dog'::species_type, 'cat'::species_type], p_emergency_intake boolean DEFAULT true, p_documents text[] DEFAULT ARRAY[]::text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid;
  v_provider_id uuid;
  v_location_id uuid;
  v_point geometry(Point, 4326);
begin
  v_user_id := auth.uid();
  if v_user_id is null and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'Authentication required';
  end if;

  if v_user_id is null then
    select id into v_user_id from public.profiles limit 1;
  end if;

  -- Verify name
  if p_name is null or trim(p_name) = '' then
    raise exception 'Shelter name is required';
  end if;

  -- Coordinates
  v_point := ST_SetSRID(ST_MakePoint(coalesce(p_lng, 90.3752), coalesce(p_lat, 23.7465)), 4326);

  -- 1. Insert into providers
  insert into public.providers (
    owner_user_id,
    type,
    name_en,
    name_bn,
    phone,
    email,
    verification
  ) values (
    v_user_id,
    'shelter'::provider_type,
    trim(p_name),
    p_name_bn,
    p_phone,
    p_email,
    'pending'::verification_status
  )
  returning id into v_provider_id;

  -- 2. Insert into provider_locations
  insert into public.provider_locations (
    provider_id,
    name_en,
    name_bn,
    address_en,
    address_bn,
    upazila_id,
    location,
    is_active
  ) values (
    v_provider_id,
    trim(p_name),
    p_name_bn,
    p_address,
    p_address_bn,
    p_upazila_id,
    v_point,
    true
  )
  returning id into v_location_id;

  -- 3. Register user role 'shelter' as pending verification
  insert into public.user_roles (
    user_id,
    role,
    status
  ) values (
    v_user_id,
    'shelter'::user_role,
    'pending'::verification_status
  )
  on conflict (user_id, role) do update
  set status = case
    when user_roles.status = 'verified' then 'verified'
    else 'pending'::verification_status
  end;

  return jsonb_build_object(
    'success', true,
    'providerId', v_provider_id,
    'locationId', v_location_id,
    'name', p_name,
    'capacity', p_capacity,
    'status', 'pending',
    'message', 'Shelter registered successfully and submitted for admin verification'
  );
end;
$function$;
