-- ============================================================================
-- Security fix: schedule/exception management not scoped to owner (FIND-09)
-- ----------------------------------------------------------------------------
-- save_schedule_rules and add_availability_exception authorised ANY provider/vet
-- for ANY location, and delete_availability_exception had NO authorisation at
-- all (an anonymous caller could delete any clinic's holiday). Scope all three
-- to the provider that owns the location (or a vet assigned to it, or admin).
-- Forward-only.
-- ============================================================================

create or replace function public.is_provider_for_location(p_location_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select coalesce(
    exists (
      select 1 from public.provider_locations pl
      join public.providers pr on pr.id = pl.provider_id
      where pl.id = p_location_id and pr.owner_user_id = auth.uid()
    )
    or exists (
      select 1 from public.location_vets lv
      where lv.location_id = p_location_id and lv.vet_id = auth.uid()
    ), false);
$fn$;

revoke all on function public.is_provider_for_location(uuid) from public;
grant execute on function public.is_provider_for_location(uuid) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.save_schedule_rules(p_location_id uuid, p_vet_id uuid DEFAULT NULL::uuid, p_rules jsonb DEFAULT '[]'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_rule jsonb;
  v_weekday smallint;
  v_start time;
  v_end time;
  v_mode schedule_mode;
  v_slot_mins smallint;
  v_capacity smallint;
  v_max_serials smallint;
  v_count integer := 0;
begin
  -- Validate caller has permission on this location
  -- (Provider owner, vet, or admin)
  if not (
    public.is_admin() or
    public.is_provider_for_location(p_location_id) or
    public.is_superuser_session()
  ) then
    raise exception 'Unauthorized to manage schedule for location %', p_location_id;
  end if;

  -- Delete existing rules for this location and vet
  if p_vet_id is null then
    delete from public.availability_rules
    where location_id = p_location_id
      and vet_id is null;
  else
    delete from public.availability_rules
    where location_id = p_location_id
      and vet_id = p_vet_id;
  end if;

  -- Insert new rules
  for v_rule in select * from jsonb_array_elements(p_rules)
  loop
    v_weekday     := (v_rule->>'weekday')::smallint;
    v_start       := (v_rule->>'startTime')::time;
    v_end         := (v_rule->>'endTime')::time;
    v_mode        := coalesce((v_rule->>'mode')::schedule_mode, 'slot'::schedule_mode);
    v_slot_mins   := coalesce((v_rule->>'slotMinutes')::smallint, 20);
    v_capacity    := coalesce((v_rule->>'capacity')::smallint, 1);
    v_max_serials := (v_rule->>'maxSerials')::smallint;

    if v_start >= v_end then
      raise exception 'Start time % must be before end time % for weekday %', v_start, v_end, v_weekday;
    end if;

    if v_mode = 'serial' and v_max_serials is null then
      v_max_serials := 50; -- Default sensible limit for serial session
    end if;

    insert into public.availability_rules (
      location_id,
      vet_id,
      weekday,
      start_time,
      end_time,
      mode,
      slot_minutes,
      capacity,
      max_serials
    ) values (
      p_location_id,
      p_vet_id,
      v_weekday,
      v_start,
      v_end,
      v_mode,
      v_slot_mins,
      v_capacity,
      v_max_serials
    );

    v_count := v_count + 1;
  end loop;

  return jsonb_build_object(
    'success', true,
    'locationId', p_location_id,
    'rulesSaved', v_count
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.add_availability_exception(p_location_id uuid, p_date date, p_is_closed boolean DEFAULT true, p_note text DEFAULT NULL::text, p_vet_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_id uuid;
begin
  if not (
    public.is_admin() or
    public.is_provider_for_location(p_location_id) or
    public.is_superuser_session()
  ) then
    raise exception 'Unauthorized to manage exceptions for location %', p_location_id;
  end if;

  -- Upsert: remove existing exception for this exact date/location/vet first
  delete from public.availability_exceptions
  where location_id = p_location_id
    and date = p_date
    and (
      (p_vet_id is null and vet_id is null) or
      (vet_id = p_vet_id)
    );

  insert into public.availability_exceptions (
    location_id,
    vet_id,
    date,
    is_closed,
    note
  ) values (
    p_location_id,
    p_vet_id,
    p_date,
    p_is_closed,
    p_note
  )
  returning id into v_id;

  return jsonb_build_object(
    'success', true,
    'id', v_id,
    'date', p_date,
    'isClosed', p_is_closed,
    'note', p_note
  );
end;
$function$;

create or replace function public.delete_availability_exception(p_exception_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $fn$
declare
  v_location_id uuid;
begin
  select location_id into v_location_id
  from public.availability_exceptions
  where id = p_exception_id;

  if v_location_id is null then
    raise exception 'Availability exception not found';
  end if;

  if not (
    public.is_admin() or
    public.is_provider_for_location(v_location_id) or
    public.is_superuser_session()
  ) then
    raise exception 'Unauthorized to manage exceptions for this location';
  end if;

  delete from public.availability_exceptions where id = p_exception_id;

  return jsonb_build_object('success', true, 'deletedId', p_exception_id);
end;
$fn$;
