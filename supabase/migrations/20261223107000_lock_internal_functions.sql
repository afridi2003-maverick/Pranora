-- ============================================================
-- Privileged functions: closed to signed-out visitors by default
--
-- Every SECURITY DEFINER function was callable without signing in. Several had
-- no permission check, and others compared auth.uid() inside "if not (...)",
-- which is NULL for a signed-out caller and so never raised.
-- ============================================================

create or replace function public.link_pet_rescue_case(p_pet_id uuid, p_rescue_case_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not (
    public.is_admin()
    or (
      exists (
        select 1 from public.pets p
        where p.id = p_pet_id and p.owner_id = auth.uid()
      )
      and exists (
        select 1 from public.rescue_cases rc
        where rc.id = p_rescue_case_id
          and (rc.assigned_rescuer_id = auth.uid() or public.has_role('shelter'::user_role))
      )
    )
  ) then
    raise exception 'Unauthorized to link this pet to the rescue case';
  end if;

  update public.pets
  set rescue_case_id = p_rescue_case_id,
      updated_at = now()
  where id = p_pet_id;

  update public.rescue_cases
  set pet_id = p_pet_id,
      updated_at = now()
  where id = p_rescue_case_id;
end;
$function$;

create or replace function public.generate_vaccine_schedule(p_pet_id uuid, p_template_id integer)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_pet         record;
  v_tmpl        record;
  v_first_due   date;
  i             integer;
begin
  select * into v_pet  from public.pets             where id = p_pet_id;
  select * into v_tmpl from public.vaccine_templates where id = p_template_id;

  if v_pet.id is null then
    raise exception 'pet not found: %', p_pet_id;
  end if;
  if v_pet.owner_id is distinct from auth.uid() and not public.is_admin() then
    raise exception 'Unauthorized to manage vaccinations for this pet';
  end if;
  if v_tmpl.id is null then
    raise exception 'vaccine_template not found: %', p_template_id;
  end if;

  -- Compute first due date from date_of_birth; fall back to today
  v_first_due := coalesce(v_pet.date_of_birth, current_date)
                 + (v_tmpl.first_dose_age_weeks * 7);

  for i in 1 .. v_tmpl.doses loop
    insert into public.vaccinations (pet_id, template_id, name, due_date)
    values (
      p_pet_id,
      p_template_id,
      v_tmpl.name_bn,   -- display name; app layer picks locale via pickLocale()
      v_first_due + ((i - 1) * coalesce(v_tmpl.repeat_every_days, 0))
    )
    on conflict do nothing;
  end loop;
end;
$function$;

create or replace function public.alert_nearby_users_for_lost_found(p_report_id uuid, p_radius_km numeric DEFAULT 3.0)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_report public.animal_reports%rowtype;
  v_count integer := 0;
  v_target record;
  v_title_bn text;
  v_title_en text;
  v_body_bn text;
  v_body_en text;
begin
  select * into v_report
  from public.animal_reports
  where id = p_report_id;

  if not found then
    raise exception 'Animal report not found: %', p_report_id;
  end if;

  if v_report.reporter_id is distinct from auth.uid() and not public.is_admin() then
    raise exception 'Unauthorized: only the reporter can alert nearby users';
  end if;

  -- One alert per report, within a neighbourhood
  p_radius_km := least(greatest(coalesce(p_radius_km, 3.0), 0.5), 10);
  if exists (
    select 1 from public.notifications n
    where n.data->>'type' = 'nearby_lost_found_alert'
      and n.data->>'report_id' = p_report_id::text
  ) then
    return 0;
  end if;

  if v_report.kind not in ('lost', 'found') then
    return 0;
  end if;

  v_title_bn := case
    when v_report.kind = 'lost' then '⚠️ আপনার এলাকায় প্রাণী হারিয়েছে!'
    else '🐾 আপনার এলাকায় প্রাণী উদ্ধার/পাওয়া গেছে!'
  end;

  v_title_en := case
    when v_report.kind = 'lost' then '⚠️ Lost Pet Alert in Your Area!'
    else '🐾 Found Pet Alert in Your Area!'
  end;

  v_body_bn := 'এলাকা: ' || coalesce(v_report.area_text, 'নিকটবর্তী') || '। প্রজাতি: ' || coalesce(v_report.species::text, 'প্রাণী') || '। বিস্তারিত দেখুন ও চোখ রাখুন।';
  v_body_en := 'Area: ' || coalesce(v_report.area_text, 'Nearby') || '. Species: ' || coalesce(v_report.species::text, 'animal') || '. Check details and keep an eye out.';

  for v_target in
    with nearby_users as (
      select a.user_id
      from public.addresses a
      where a.location is not null
        and st_dwithin(a.location, v_report.location, coalesce(p_radius_km, 3.0) * 1000)
        and (v_report.reporter_id is null or a.user_id <> v_report.reporter_id)
      union
      select rp.user_id
      from public.rescuer_profiles rp
      where rp.base_location is not null
        and rp.is_available = true
        and st_dwithin(rp.base_location, v_report.location, coalesce(p_radius_km, 3.0) * 1000)
        and (v_report.reporter_id is null or rp.user_id <> v_report.reporter_id)
    )
    select distinct user_id from nearby_users
  loop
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
      v_target.user_id,
      v_title_bn,
      v_title_en,
      v_body_bn,
      v_body_en,
      'in_app',
      jsonb_build_object(
        'type', 'nearby_lost_found_alert',
        'report_id', p_report_id,
        'kind', v_report.kind,
        'species', v_report.species
      )
    );
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

create or replace function public.find_potential_duplicate_reports(p_report_id uuid, p_radius_meters integer DEFAULT 1500)
 RETURNS TABLE(id uuid, reporter_id uuid, kind animal_report_kind, species species_type, urgency urgency_level, description text, photos text[], area_text text, status rescue_status, distance_meters double precision, created_at timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_location geography(Point, 4326);
  v_species public.species_type;
  v_created_at timestamptz;
begin
  if not (public.is_admin() or public.has_role('shelter'::user_role)) then
    raise exception 'Unauthorized: only shelters and admins can review duplicate reports';
  end if;

  -- Fetch target report details
  select r.location, r.species, r.created_at
    into v_location, v_species, v_created_at
    from public.animal_reports r
   where r.id = p_report_id;

  if not found then
    raise exception 'Target animal report not found';
  end if;

  return query
  select
    r.id,
    r.reporter_id,
    r.kind,
    r.species,
    r.urgency,
    r.description,
    r.photos,
    r.area_text,
    r.status,
    round(st_distance(r.location, v_location)::numeric, 1)::double precision as distance_meters,
    r.created_at
  from public.animal_reports r
  where r.id <> p_report_id
    and r.duplicate_of is null
    and (r.species = v_species or v_species = 'other' or r.species = 'other')
    and r.status not in ('closed')
    and r.created_at between (v_created_at - interval '7 days') and (v_created_at + interval '7 days')
    and st_dwithin(r.location, v_location, p_radius_meters)
  order by distance_meters asc, r.created_at desc;
end;
$function$;

create or replace function public.nearby_rescuers(p_lat double precision, p_lng double precision, p_radius_m integer DEFAULT NULL::integer, p_species species_type DEFAULT NULL::species_type)
 RETURNS TABLE(rescuer_id uuid, distance_meters double precision, radius_km numeric, is_available boolean, species species_type[], display_name text, avatar_url text, active_cases_count integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_point geography(Point, 4326);
begin
  if not (public.is_admin() or public.has_role('shelter'::user_role) or public.has_role('rescuer'::user_role)) then
    raise exception 'Unauthorized: only rescue teams can look up rescuers';
  end if;

  if p_lat is null or p_lng is null then
    raise exception 'Latitude and longitude are required';
  end if;

  v_point := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;

  return query
  select
    rp.user_id as rescuer_id,
    round(st_distance(rp.base_location, v_point)::numeric, 1)::double precision as distance_meters,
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
  order by distance_meters asc;
end;
$function$;

create or replace function public.escalate_unreviewed_rescue_reports()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_escalation_minutes integer := 15;
  v_overdue_record record;
  v_admin_id uuid;
  v_escalated_count integer := 0;
  v_escalated_ids uuid[] := array[]::uuid[];
  v_payload jsonb;
  v_district_name text;
begin
  -- Runs from cron or the service role; a signed-in caller must be an admin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'Unauthorized: only administrators can escalate reports';
  end if;

  -- Read configured escalation threshold (default 15)
  select coalesce((value#>>'{}')::integer, 15)
  into v_escalation_minutes
  from public.app_config
  where key = 'rescue_escalation_minutes';

  if v_escalation_minutes is null or v_escalation_minutes <= 0 then
    v_escalation_minutes := 15;
  end if;

  -- Scan for unreviewed urgent reports past threshold that have not yet been escalated
  for v_overdue_record in
    select id, species, urgency, area_text, district_id, kind, created_at
    from public.animal_reports
    where status = 'submitted'
      and urgency in ('high', 'critical')
      and escalated_at is null
      and created_at <= (now() - (v_escalation_minutes || ' minutes')::interval)
    order by created_at asc
  loop
    -- Mark as escalated
    update public.animal_reports
    set escalated_at = now(),
        updated_at = now()
    where id = v_overdue_record.id;

    v_escalated_ids := array_append(v_escalated_ids, v_overdue_record.id);
    v_escalated_count := v_escalated_count + 1;

    -- Lookup district name if present
    v_district_name := null;
    if v_overdue_record.district_id is not null then
      select name_bn into v_district_name
      from public.districts
      where id = v_overdue_record.district_id;
    end if;

    v_payload := jsonb_build_object(
      'report_id', v_overdue_record.id,
      'species', v_overdue_record.species,
      'urgency', v_overdue_record.urgency,
      'area_text', coalesce(v_overdue_record.area_text, v_district_name, 'Unknown'),
      'is_escalated', true,
      'elapsed_minutes', extract(epoch from (now() - v_overdue_record.created_at)) / 60,
      'title_bn', '🚨 [জরুরি এস্কেলেশন] উদ্ধার রিপোর্ট ' || v_escalation_minutes || ' মিনিট ধরে অমীমাংসিত',
      'title_en', '🚨 [Urgent Escalation] Rescue report unreviewed for ' || v_escalation_minutes || '+ minutes',
      'body_bn', 'রিপোর্ট #' || substr(v_overdue_record.id::text, 1, 8) || ' (' || coalesce(v_district_name, 'এলাকা') || ') এখনও কোনো পর্যালোচক গ্রহণ করেননি। অনতিবিলম্বে হস্তক্ষেপ করুন।',
      'body_en', 'Report #' || substr(v_overdue_record.id::text, 1, 8) || ' (' || coalesce(v_overdue_record.area_text, 'area') || ') is still unreviewed. Urgent admin action needed.'
    );

    -- Broadcast to all admins (Push + SMS + In-App)
    for v_admin_id in
      select distinct ur.user_id
      from public.user_roles ur
      where ur.role = 'admin'
        and ur.status = 'verified'
    loop
      perform public.notify(
        v_admin_id,
        'urgent_rescue_escalation',
        v_payload,
        array['push', 'sms', 'in_app']
      );
    end loop;
  end loop;

  return jsonb_build_object(
    'success', true,
    'escalated_count', v_escalated_count,
    'escalated_ids', v_escalated_ids,
    'threshold_minutes', v_escalation_minutes
  );
end;
$function$;

create or replace function public.process_due_adoption_followups()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer := 0;
  r record;
begin
  -- Runs from cron or the service role; a signed-in caller must be an admin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'Unauthorized: only administrators can process follow-ups';
  end if;

  for r in
    select f.id as followup_id,
           f.due_on,
           h.to_user_id,
           h.pet_id,
           coalesce(p.name, 'আপনার পোষা প্রাণী') as pet_name_bn,
           coalesce(p.name, 'your adopted pet') as pet_name_en
      from public.adoption_followups f
      join public.adoption_handovers h on h.id = f.handover_id
      left join public.pets p on p.id = h.pet_id
     where f.due_on <= current_date
       and f.sent_at is null
  loop
    -- Mark sent
    update public.adoption_followups
       set sent_at = now()
     where id = r.followup_id;

    -- Send notification to adopter
    perform public.create_notification(
      r.to_user_id,
      'দত্তক পরবর্তী ফলো-আপ: কেমন আছে ' || r.pet_name_bn || '?',
      'Adoption Follow-Up: How is ' || r.pet_name_en || ' doing?',
      'দত্তক নেওয়ার পর প্রাণীর সার্বিক সুস্থতা ও খবরাখবর জানাতে একটি ছোট চেক-ইন করুন।',
      'Please take a moment to provide a quick welfare check-in update on your adopted pet.',
      jsonb_build_object(
        'type', 'adoption_followup',
        'followup_id', r.followup_id,
        'pet_id', r.pet_id
      ),
      'in_app'
    );

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

create or replace function public.initiate_call(p_booking_id uuid, p_call_type text)
 RETURNS call_sessions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_room_name text;
  v_booking public.bookings;
  v_vet_user_id uuid;
  v_session public.call_sessions;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_call_type not in ('audio', 'video') then
    raise exception 'Invalid call type: %', p_call_type;
  end if;

  select * into v_booking from public.bookings where id = p_booking_id;
  if v_booking.id is null then
    raise exception 'Booking not found';
  end if;
  if v_booking.owner_id is distinct from v_user_id
     and not public.can_manage_booking(v_booking.location_id, v_booking.vet_id) then
    raise exception 'Not authorized to start a call for this booking';
  end if;
  select user_id into v_vet_user_id from public.vets where id = v_booking.vet_id;

  v_room_name := 'pranora-' || p_call_type || '-' || left(p_booking_id::text, 8);

  insert into public.call_sessions (
    booking_id,
    call_type,
    status,
    room_name,
    initiated_by_user_id,
    owner_user_id,
    vet_user_id,
    started_at
  )
  values (
    p_booking_id,
    p_call_type,
    'pending',
    v_room_name,
    v_user_id,
    v_booking.owner_id,
    v_vet_user_id,
    now()
  )
  returning * into v_session;

  return v_session;
end;
$function$;

-- Calls are created and ended through initiate_call and end_call
drop policy if exists "call_sessions: participants can insert" on public.call_sessions;

do $$
declare
  f record;
begin
  -- Close everything privileged to signed-out visitors except public lookups
  for f in
    select p.oid::regprocedure as sig, p.proname
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prosecdef
      and p.prokind = 'f'
      and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
      and p.proname not in (
        'is_admin', 'has_role', 'can_manage_location', 'can_manage_booking',
        'available_slots', 'get_vet_schedule', 'is_location_open', 'nearby_clinics',
        'confirm_email_verification'
      )
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    -- Internal helpers are not for signed-in clients either
    if f.proname in ('register_pet_ownership', 'trigger_send_reminders', 'check_signup_duplicates') then
      execute format('revoke execute on function %s from authenticated', f.sig);
      execute format('grant execute on function %s to service_role', f.sig);
    end if;
  end loop;
end;
$$;
