-- An accepted report goes to every free rescuer whose range covers it. The first one who says yes
-- gets the case, and nobody has to choose a rescuer. A notice of a lost pet is no rescue: its
-- owner closes it, and an admin may take it down.

-- 1. Many may be asked about a case, one may have it
drop index if exists public.rescue_assignments_one_active;
create unique index if not exists rescue_assignments_one_accepted
  on public.rescue_assignments (case_id) where status = 'accepted';
create unique index if not exists rescue_assignments_one_per_rescuer
  on public.rescue_assignments (case_id, rescuer_id) where status in ('offered', 'accepted');

-- 2. Asks everyone who fits and was not asked before, or only the rescuer given
create or replace function public.offer_open_case(p_case_id uuid, p_rescuer_id uuid default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case public.rescue_cases%rowtype;
  v_report public.animal_reports%rowtype;
  v_asked_by uuid;
  v_rescuer_id uuid;
  v_count integer := 0;
begin
  select * into v_case from public.rescue_cases where id = p_case_id for update;
  if not found or v_case.assigned_rescuer_id is not null
    or v_case.status not in ('submitted', 'under_review', 'assigned') then
    return 0;
  end if;

  select * into v_report from public.animal_reports where id = v_case.report_id;
  v_asked_by := coalesce(v_report.reviewed_by, auth.uid());
  if v_report.kind = 'lost' or v_report.location is null or v_asked_by is null then
    return 0;
  end if;

  for v_rescuer_id in
    insert into public.rescue_assignments (case_id, rescuer_id, assigned_by, status)
    select p_case_id, rp.user_id, v_asked_by, 'offered'
    from public.rescuer_profiles rp
    where (p_rescuer_id is null or rp.user_id = p_rescuer_id)
      and rp.is_available
      and rp.base_location is not null
      and st_dwithin(rp.base_location, v_report.location, rp.radius_km * 1000)
      and v_report.species = any (rp.species)
      and public.active_account_has_role(rp.user_id, array['rescuer']::public.user_role[])
      and not exists (
        select 1 from public.rescue_assignments ra
        where ra.case_id = p_case_id
          and ra.rescuer_id = rp.user_id
          and ra.status in ('offered', 'accepted', 'declined')
      )
    returning rescuer_id
  loop
    v_count := v_count + 1;
    -- Says nothing about the place or the reporter
    perform public.notify(
      v_rescuer_id,
      'rescue_offer',
      jsonb_build_object(
        'type', 'rescue_offer',
        'title_bn', 'নতুন উদ্ধার কেস',
        'title_en', 'New rescue case',
        'body_bn', 'আপনার এলাকায় একটি কেস উত্তরের অপেক্ষায় আছে। যিনি আগে গ্রহণ করবেন, কেসটি তাঁর।',
        'body_en', 'A case in your area is waiting for an answer. The first to accept gets it.'
      ),
      array['in_app']
    );
  end loop;

  if v_count > 0 and v_case.status <> 'assigned' then
    update public.rescue_cases set status = 'assigned', updated_at = now() where id = p_case_id;
    update public.animal_reports set status = 'assigned', updated_at = now() where id = v_case.report_id;
    insert into public.rescue_case_updates (case_id, author_id, status, note)
    values (p_case_id, v_asked_by, 'assigned', 'Offered assignment to rescuer');
  end if;
  return v_count;
end;
$$;
revoke all on function public.offer_open_case(uuid, uuid) from public, anon, authenticated;

-- 3. Someone who becomes free, moves, widens the range or is verified gets the cases still waiting
create or replace function public.trg_offer_waiting_cases()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case_id uuid;
begin
  -- A problem here must never cost the rescuer their own change
  begin
    for v_case_id in
      select id from public.rescue_cases
      where assigned_rescuer_id is null and status in ('submitted', 'under_review', 'assigned')
      order by id
    loop
      perform public.offer_open_case(v_case_id, new.user_id);
    end loop;
  exception when others then
    raise warning 'waiting cases were not offered to %: %', new.user_id, sqlerrm;
  end;
  return new;
end;
$$;
revoke all on function public.trg_offer_waiting_cases() from public, anon, authenticated;

drop trigger if exists trg_rescuer_profiles_offer_cases on public.rescuer_profiles;
create trigger trg_rescuer_profiles_offer_cases
  after insert or update of is_available, base_location, radius_km, species on public.rescuer_profiles
  for each row when (new.is_available) execute function public.trg_offer_waiting_cases();

drop trigger if exists trg_user_roles_offer_cases on public.user_roles;
create trigger trg_user_roles_offer_cases
  after insert or update of status on public.user_roles
  for each row when (new.role = 'rescuer' and new.status = 'verified')
  execute function public.trg_offer_waiting_cases();

-- 4. Accepting a report asks the rescuers at once
create or replace function public.review_animal_report(
  p_report_id uuid,
  p_accept boolean,
  p_shelter_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case_id uuid;
  v_report public.animal_reports%rowtype;
begin
  if not (public.is_admin() or public.has_role('shelter')) then
    raise exception 'Unauthorized: Only admins or verified shelters can review animal reports';
  end if;

  select * into v_report
  from public.animal_reports
  where id = p_report_id
  for update;

  if not found then
    raise exception 'Animal report not found: %', p_report_id;
  end if;

  if v_report.status not in ('submitted', 'under_review') then
    raise exception 'Cannot review report with status: %', v_report.status;
  end if;

  if p_accept and v_report.kind = 'lost' then
    raise exception 'A notice of a lost pet needs no rescue';
  end if;

  update public.animal_reports
  set status = (case when p_accept then 'under_review' else 'rejected' end)::public.rescue_status,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      updated_at = now()
  where id = p_report_id;

  if not p_accept then
    return null;
  end if;

  insert into public.rescue_cases (report_id, shelter_id, status)
  values (p_report_id, p_shelter_id, 'under_review')
  returning id into v_case_id;

  insert into public.rescue_case_updates (case_id, author_id, status, note)
  values (v_case_id, auth.uid(), 'under_review', 'Report approved and case opened for rescue coordination');

  perform public.offer_open_case(v_case_id);
  return v_case_id;
end;
$$;

-- 5. The first yes wins. The case is locked first, so two answers at the same moment wait in turn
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
  select rc.* into v_case
  from public.rescue_cases rc
  where rc.id = (select case_id from public.rescue_assignments where id = p_assignment_id)
  for update;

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

  if v_case.status in ('closed', 'rejected', 'duplicate') then
    raise exception 'This case is no longer open';
  end if;

  if p_accept then
    if not public.has_role(v_assignment.rescuer_id, 'rescuer'::public.user_role) then
      raise exception 'Only a verified rescuer can accept a case';
    end if;

    update public.rescue_assignments
    set status = 'withdrawn', responded_at = now()
    where case_id = v_case.id and status = 'offered' and id <> p_assignment_id;

    update public.rescue_assignments
    set status = 'accepted', responded_at = now()
    where id = p_assignment_id;

    update public.rescue_cases
    set status = 'rescue_in_progress',
        assigned_rescuer_id = v_assignment.rescuer_id,
        updated_at = now()
    where id = v_case.id;

    update public.animal_reports
    set status = 'rescue_in_progress', updated_at = now()
    where id = v_case.report_id;

    insert into public.rescue_case_updates (case_id, author_id, status, note)
    values (v_case.id, auth.uid(), 'rescue_in_progress', 'Rescuer accepted assignment. Rescue in progress.');
    return true;
  end if;

  update public.rescue_assignments
  set status = 'declined', decline_reason = p_decline_reason, responded_at = now()
  where id = p_assignment_id;

  -- While others can still say yes, nothing changes for the case
  if not exists (
    select 1 from public.rescue_assignments where case_id = v_case.id and status = 'offered'
  ) then
    update public.rescue_cases
    set status = 'under_review', assigned_rescuer_id = null, updated_at = now()
    where id = v_case.id;

    update public.animal_reports
    set status = 'under_review', updated_at = now()
    where id = v_case.report_id;
  end if;

  insert into public.rescue_case_updates (case_id, author_id, status, note)
  values (
    v_case.id,
    auth.uid(),
    (select status from public.rescue_cases where id = v_case.id),
    coalesce('Rescuer declined assignment: ' || p_decline_reason, 'Rescuer declined assignment')
  );
  return false;
end;
$$;

-- 6. The old index kept a case someone works on from being offered again. Older apps still call this
create or replace function public.trg_no_offer_after_yes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (
    select 1 from public.rescue_assignments where case_id = new.case_id and status = 'accepted'
  ) then
    raise exception 'A rescuer already has this case';
  end if;
  return new;
end;
$$;
revoke all on function public.trg_no_offer_after_yes() from public, anon, authenticated;

drop trigger if exists trg_rescue_assignments_one_yes on public.rescue_assignments;
create trigger trg_rescue_assignments_one_yes
  before insert on public.rescue_assignments
  for each row when (new.status = 'offered') execute function public.trg_no_offer_after_yes();

-- 7. Notices of lost pets
create or replace function public.close_lost_notice(p_report_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.animal_reports%rowtype;
begin
  select * into v_report from public.animal_reports where id = p_report_id for update;

  if auth.uid() is null or not found or v_report.kind <> 'lost'
    or (v_report.reporter_id is distinct from auth.uid() and not public.is_admin()) then
    raise exception 'Notice not found' using errcode = '42501';
  end if;

  -- The owner found the pet, or an admin took the notice down
  update public.animal_reports
  set status = (case when v_report.reporter_id = auth.uid() then 'closed' else 'rejected' end)::public.rescue_status,
      updated_at = now()
  where id = p_report_id and status not in ('closed', 'rejected', 'duplicate');
end;
$$;
revoke all on function public.close_lost_notice(uuid) from public, anon;
grant execute on function public.close_lost_notice(uuid) to authenticated;

-- 8. Cases already waiting
select public.offer_open_case(id) from public.rescue_cases
where assigned_rescuer_id is null and status in ('submitted', 'under_review', 'assigned');
