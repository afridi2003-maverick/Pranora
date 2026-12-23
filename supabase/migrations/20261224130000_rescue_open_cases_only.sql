-- ============================================================
-- Rescuers answer open cases only
--
-- * Answering an old offer reopened a case that was already closed or merged, and a
--   rescuer whose verification was taken away could still accept one and so read the
--   exact place and phone number.
-- * A rescuer's area and animals, and the notes and photos on a case, had no limits in
--   the database.
-- ============================================================

-- 1. As in 20261223090100, plus the two checks after the case is locked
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

  -- Answering used to put a closed or merged case back in progress
  if v_case.status in ('closed', 'rejected', 'duplicate') then
    raise exception 'This case is no longer open';
  end if;

  if p_accept and not public.has_role(v_assignment.rescuer_id, 'rescuer'::public.user_role) then
    raise exception 'Only a verified rescuer can accept a case';
  end if;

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

revoke all on function public.respond_to_assignment(uuid, boolean, text) from public, anon;
grant execute on function public.respond_to_assignment(uuid, boolean, text) to authenticated, service_role;

-- 2. The same limits as UpsertRescuerProfileSchema
update public.rescuer_profiles
set radius_km = least(greatest(radius_km, 0.5), 100)
where radius_km not between 0.5 and 100;
update public.rescuer_profiles
set species = '{dog,cat}'
where cardinality(species) = 0;

alter table public.rescuer_profiles
  add constraint rescuer_profiles_radius check (radius_km between 0.5 and 100),
  add constraint rescuer_profiles_species check (cardinality(species) > 0);

-- 3. People may write 1000 characters; closing and declining put a few words before theirs.
--    Older entries are left as they are.
alter table public.rescue_case_updates
  add constraint rescue_case_updates_note_length check (char_length(note) <= 1100) not valid,
  add constraint rescue_case_updates_photo_count check (cardinality(photos) <= 6) not valid;
