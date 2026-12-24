-- ============================================================
-- Rescue: only the assigned rescuer sees the exact place and phone
--
-- * Every verified rescuer could read every report, with its exact location and
--   the reporter's phone number.
-- * A rescuer could edit their own assignment or case row directly, including
--   which case or report it pointed to, and so reach other people's reports.
-- * close_rescue_case compared a missing rescuer with "=", which gives null, so
--   any signed-in user could close a case that had no rescuer yet.
-- ============================================================

-- 1. Reports: the reporter, rescue staff, and the rescuer working on the case
drop policy if exists "animal_reports_select_authorized" on public.animal_reports;
create policy "animal_reports_select_authorized"
  on public.animal_reports for select
  using (
    reporter_id = auth.uid()
    or public.is_admin()
    or public.has_role('shelter')
    or exists (
      select 1 from public.rescue_cases rc
      where rc.report_id = animal_reports.id
        and rc.assigned_rescuer_id = auth.uid()
    )
  );

-- 2. Rescuers answer and close through respond_to_assignment and close_rescue_case only
drop policy if exists "rescue_assignments_update_rescuer" on public.rescue_assignments;
create policy "rescue_assignments: admin update"
  on public.rescue_assignments for update
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "rescue_cases_update_authorized" on public.rescue_cases;
create policy "rescue_cases: staff update"
  on public.rescue_cases for update
  using (public.is_admin() or public.has_role('shelter'))
  with check (public.is_admin() or public.has_role('shelter'));

-- 3. What a rescuer may know before accepting: no phone, no reporter, a ~1 km area
create or replace function public.my_rescue_offer_previews()
returns table (
  assignment_id uuid,
  report_id uuid,
  kind public.animal_report_kind,
  species public.species_type,
  urgency public.urgency_level,
  description text,
  photos text[],
  area_text text,
  upazila_id integer,
  district_id smallint,
  status public.rescue_status,
  last_seen_at timestamptz,
  created_at timestamptz,
  updated_at timestamptz,
  approx_lat double precision,
  approx_lng double precision
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  return query
  select
    ra.id, r.id, r.kind, r.species, r.urgency, r.description, r.photos, r.area_text,
    r.upazila_id, r.district_id, r.status, r.last_seen_at, r.created_at, r.updated_at,
    st_y(st_snaptogrid(r.location::geometry, 0.01)),
    st_x(st_snaptogrid(r.location::geometry, 0.01))
  from public.rescue_assignments ra
  join public.rescue_cases rc on rc.id = ra.case_id
  join public.animal_reports r on r.id = rc.report_id
  where ra.rescuer_id = auth.uid()
    and ra.status in ('offered', 'declined');
end;
$$;

revoke all on function public.my_rescue_offer_previews() from public, anon;
grant execute on function public.my_rescue_offer_previews() to authenticated, service_role;

-- 4. Closing a case: same rules as before, but a missing rescuer no longer passes the check
create or replace function public.close_rescue_case(
  p_case_id uuid,
  p_outcome public.rescue_outcome,
  p_note text default null,
  p_pet_id uuid default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.rescue_cases%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select * into v_case
  from public.rescue_cases
  where id = p_case_id
  for update;

  if not found then
    raise exception 'Rescue case not found: %', p_case_id;
  end if;

  -- Permission: assigned rescuer, case shelter, or admin
  if not coalesce(
    v_case.assigned_rescuer_id is not distinct from auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.providers p
      where p.id = v_case.shelter_id and p.owner_user_id = auth.uid()
    ),
    false
  ) then
    raise exception 'Unauthorized: Only the assigned rescuer, case shelter, or admin can close a case';
  end if;

  if p_outcome is null then
    raise exception 'Outcome is required to close a rescue case';
  end if;

  update public.rescue_cases
  set status = 'closed',
      outcome = p_outcome,
      outcome_note = p_note,
      pet_id = coalesce(p_pet_id, v_case.pet_id),
      closed_at = now(),
      updated_at = now()
  where id = p_case_id;

  update public.animal_reports
  set status = 'closed',
      updated_at = now()
  where id = v_case.report_id;

  insert into public.rescue_case_updates (case_id, author_id, status, note)
  values (
    p_case_id,
    auth.uid(),
    'closed',
    'Case closed with outcome: ' || p_outcome::text || '. ' || coalesce(p_note, '')
  );

  return true;
end;
$$;

revoke all on function public.close_rescue_case(uuid, public.rescue_outcome, text, uuid) from public, anon;
grant execute on function public.close_rescue_case(uuid, public.rescue_outcome, text, uuid) to authenticated, service_role;
