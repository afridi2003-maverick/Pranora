-- ============================================================================
-- Security fix: NULL-comparison authorization bypass (AUDIT FIND-02)
-- ----------------------------------------------------------------------------
-- These functions guarded ownership with `X <> auth.uid() and not is_admin()`.
-- For an anonymous caller auth.uid() is NULL, so `X <> NULL` is NULL and the
-- whole predicate is NULL, which `if ... then` treats as false -> the guard is
-- skipped. This let an anonymous caller transfer (steal) any pet, and bypass
-- owner checks in the other functions below.
--
-- Fix: reject a NULL auth.uid() explicitly and compare with `is distinct from`
-- (NULL-safe). Forward-only; re-creates each function via CREATE OR REPLACE.
-- ============================================================================

-- ---- transfer_pet_ownership (FIND-02) ----
create or replace function public.transfer_pet_ownership(
  p_pet_id uuid,
  p_to_user_id uuid,
  p_reason text,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current_owner_id uuid;
begin
  -- Validate reason
  if p_reason not in ('registered', 'rescue_intake', 'adoption', 'admin_transfer') then
    raise exception 'invalid ownership transfer reason: %', p_reason;
  end if;

  -- Validate recipient exists
  if not exists (select 1 from public.profiles where id = p_to_user_id) then
    raise exception 'recipient profile not found: %', p_to_user_id;
  end if;

  -- Get current owner
  select owner_id into v_current_owner_id
  from public.pets
  where id = p_pet_id and deleted_at is null;

  if v_current_owner_id is null then
    raise exception 'pet not found or has been deleted: %', p_pet_id;
  end if;

  -- Verify authorization: current owner or admin
  if auth.uid() is null or (auth.uid() is distinct from v_current_owner_id and not public.is_admin()) then
    raise exception 'permission denied: only current owner or admin can transfer ownership';
  end if;

  -- Cannot transfer to self
  if v_current_owner_id = p_to_user_id then
    raise exception 'cannot transfer ownership to yourself';
  end if;

  -- Update pet owner and clear shelter_id
  update public.pets
  set owner_id = p_to_user_id,
      shelter_id = null,
      updated_at = now()
  where id = p_pet_id;

  -- Record ownership history
  insert into public.pet_ownership_history (
    pet_id,
    from_user_id,
    to_user_id,
    reason,
    note
  ) values (
    p_pet_id,
    v_current_owner_id,
    p_to_user_id,
    p_reason,
    p_note
  );
end;
$$;

-- ---- respond_to_assignment ----
create or replace function public.respond_to_assignment(
  p_assignment_id uuid,
  p_accept boolean,
  p_decline_reason text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_assignment public.rescue_assignments%rowtype;
  v_case public.rescue_cases%rowtype;
begin
  select * into v_assignment
  from public.rescue_assignments
  where id = p_assignment_id
  for update;

  if not found then
    raise exception 'Assignment not found: %', p_assignment_id;
  end if;

  if auth.uid() is null or (v_assignment.rescuer_id is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'Unauthorized: Only the assigned rescuer can respond to this assignment';
  end if;

  if v_assignment.status <> 'offered' then
    raise exception 'Cannot respond to assignment with status %', v_assignment.status;
  end if;

  select * into v_case
  from public.rescue_cases
  where id = v_assignment.case_id
  for update;

  if p_accept then
    update public.rescue_assignments
    set status = 'accepted',
        responded_at = now()
    where id = p_assignment_id;

    update public.rescue_cases
    set status = 'rescue_in_progress',
        assigned_rescuer_id = v_assignment.rescuer_id,
        updated_at = now()
    where id = v_assignment.case_id;

    update public.animal_reports
    set status = 'rescue_in_progress',
        updated_at = now()
    where id = v_case.report_id;

    insert into public.rescue_case_updates (
      case_id,
      author_id,
      status,
      note
    ) values (
      v_assignment.case_id,
      auth.uid(),
      'rescue_in_progress',
      'Rescuer accepted assignment. Rescue in progress.'
    );

    return true;
  else
    update public.rescue_assignments
    set status = 'declined',
        decline_reason = p_decline_reason,
        responded_at = now()
    where id = p_assignment_id;

    update public.rescue_cases
    set status = 'under_review',
        assigned_rescuer_id = null,
        updated_at = now()
    where id = v_assignment.case_id;

    update public.animal_reports
    set status = 'under_review',
        updated_at = now()
    where id = v_case.report_id;

    insert into public.rescue_case_updates (
      case_id,
      author_id,
      status,
      note
    ) values (
      v_assignment.case_id,
      auth.uid(),
      'under_review',
      coalesce('Rescuer declined assignment: ' || p_decline_reason, 'Rescuer declined assignment')
    );

    return false;
  end if;
end;
$$;

-- ---- submit_adoption_followup ----
create or replace function public.submit_adoption_followup(
  p_followup_id uuid,
  p_wellbeing text,
  p_note text default null,
  p_photos text[] default '{}'
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_handover_id uuid;
  v_to_user_id uuid;
begin
  -- Validate wellbeing value
  if p_wellbeing not in ('good', 'okay', 'needs_help') then
    raise exception 'Invalid wellbeing status: %. Allowed: good, okay, needs_help', p_wellbeing;
  end if;

  -- Fetch associated handover record
  select f.handover_id, h.to_user_id
    into v_handover_id, v_to_user_id
    from public.adoption_followups f
    join public.adoption_handovers h on h.id = f.handover_id
   where f.id = p_followup_id;

  if not found then
    raise exception 'Adoption follow-up milestone not found';
  end if;

  -- Authorization check: Caller must be adopter or admin
  if auth.uid() is null or (auth.uid() is distinct from v_to_user_id and not public.is_admin()) then
    raise exception 'Unauthorized: Only the adopter can submit this follow-up update';
  end if;

  -- Update follow-up record
  update public.adoption_followups
     set wellbeing = p_wellbeing,
         note = p_note,
         photos = coalesce(p_photos, '{}'),
         answered_at = now()
   where id = p_followup_id;

  return true;
end;
$$;

-- ---- upsert_rescuer_profile ----
create or replace function public.upsert_rescuer_profile(
  p_user_id uuid,
  p_lat double precision default null,
  p_lng double precision default null,
  p_district_id smallint default null,
  p_radius_km numeric default 5.0,
  p_species public.species_type[] default '{dog,cat}',
  p_is_available boolean default true
)
returns public.rescuer_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_profile public.rescuer_profiles;
  v_point geography(Point, 4326) := null;
begin
  -- Permission check: caller must be modifying own profile or be an admin
  if auth.uid() is null or (auth.uid() is distinct from p_user_id and not public.is_admin()) then
    raise exception 'Unauthorized: Cannot modify another user''s rescuer profile';
  end if;

  if p_lat is not null and p_lng is not null then
    v_point := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  end if;

  insert into public.rescuer_profiles (
    user_id,
    base_location,
    district_id,
    radius_km,
    species,
    is_available,
    updated_at
  )
  values (
    p_user_id,
    v_point,
    p_district_id,
    coalesce(p_radius_km, 5.0),
    coalesce(p_species, '{dog,cat}'::public.species_type[]),
    coalesce(p_is_available, true),
    now()
  )
  on conflict (user_id) do update set
    base_location = coalesce(v_point, rescuer_profiles.base_location),
    district_id = coalesce(p_district_id, rescuer_profiles.district_id),
    radius_km = coalesce(p_radius_km, rescuer_profiles.radius_km),
    species = coalesce(p_species, rescuer_profiles.species),
    is_available = coalesce(p_is_available, rescuer_profiles.is_available),
    updated_at = now()
  returning * into v_profile;

  return v_profile;
end;
$$;

-- ---- share_sighting_contact ----
create or replace function public.share_sighting_contact(
  p_sighting_id uuid
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sighting public.lost_found_sightings%rowtype;
  v_report public.animal_reports%rowtype;
begin
  select * into v_sighting
  from public.lost_found_sightings
  where id = p_sighting_id;

  if not found then
    raise exception 'Sighting not found: %', p_sighting_id;
  end if;

  select * into v_report
  from public.animal_reports
  where id = v_sighting.report_id;

  -- Ensure caller is the original reporter or admin
  if auth.uid() is null or (v_report.reporter_id is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'Unauthorized to share contact for this report';
  end if;

  update public.lost_found_sightings
  set contact_shared = true
  where id = p_sighting_id;

  -- If sighting reporter is registered, notify them that contact was shared
  if v_sighting.reporter_user_id is not null then
    insert into public.notifications (
      user_id,
      title_bn,
      title_en,
      body_bn,
      body_en,
      channel,
      data
    )
    values (
      v_sighting.reporter_user_id,
      'মালিক আপনার সাথে যোগাযোগের অনুমতি দিয়েছেন',
      'Pet owner shared their contact with you',
      'আপনার সন্ধান তথ্যের প্রেক্ষিতে প্রাণীর মালিক যোগাযোগ নম্বর শেয়ার করেছেন: ' || coalesce(v_report.contact_phone, 'অ্যাপে বার্তা দেখুন'),
      'Pet owner has shared their contact: ' || coalesce(v_report.contact_phone, 'Check app details'),
      'in_app',
      jsonb_build_object(
        'type', 'contact_shared',
        'report_id', v_sighting.report_id,
        'sighting_id', p_sighting_id,
        'contact_phone', v_report.contact_phone
      )
    );
  end if;

  return true;
end;
$$;
