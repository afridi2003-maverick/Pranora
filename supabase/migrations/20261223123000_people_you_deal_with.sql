-- ============================================================
-- Names of the people you are dealing with
--
-- profiles is readable only by its owner, so every name joined from it came back
-- empty: clinics could not see who booked, reviews had no author, and nobody could
-- contact an adoption applicant. This view shows a name (and, where two people have
-- to meet, a phone and email) to the people involved and to nobody else.
-- ============================================================

create or replace function public.can_contact_person(p_person uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    p_person = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.owner_id = p_person
        and public.can_manage_booking(b.location_id, b.vet_id)
    )
    or exists (
      select 1
      from public.adoption_applications a
      join public.adoption_listings l on l.id = a.listing_id
      left join public.providers s on s.id = l.shelter_id
      where a.applicant_id = p_person
        and (l.posted_by = auth.uid() or s.owner_user_id = auth.uid())
    )
    or exists (
      select 1 from public.adoption_handovers h
      where (h.from_user_id = p_person and h.to_user_id = auth.uid())
         or (h.to_user_id = p_person and h.from_user_id = auth.uid())
    ),
    false
  );
$$;

create or replace function public.can_see_person(p_person uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
      select 1 from public.reviews r where r.author_id = p_person and not r.is_hidden
    )
    or public.can_contact_person(p_person)
    or exists (
      select 1
      from public.pet_ownership_history h
      join public.pets p on p.id = h.pet_id
      where p_person in (h.from_user_id, h.to_user_id)
        and (p.owner_id = auth.uid() or auth.uid() in (h.from_user_id, h.to_user_id))
    );
$$;

create or replace view public.people
with (security_barrier = true)
as
select
  p.id,
  p.full_name,
  p.avatar_url,
  case when public.can_contact_person(p.id) then p.phone end as phone,
  case when public.can_contact_person(p.id) then p.email end as email
from public.profiles p
where public.can_see_person(p.id);

comment on view public.people is
  'Runs with its owner''s rights on purpose: its WHERE clause decides who is visible. Read-only.';

-- A simple view can be written through, which would bypass the rules on profiles.
revoke all on public.people from public, anon, authenticated;
grant select on public.people to anon, authenticated, service_role;
grant execute on function public.can_see_person(uuid), public.can_contact_person(uuid)
  to anon, authenticated, service_role;

-- ============================================================
-- Records that were open to a whole role
-- ============================================================

-- Any vet could read every pet's private documents.
drop policy if exists "pet_documents: vet reads" on public.pet_documents;
create policy "pet_documents: vet reads"
  on public.pet_documents for select
  using (public.has_role('vet') and public.can_treat_pet(pet_id));

-- Any shelter could read everyone's adoption applications, and approve them.
-- A function, because policies on listings and handovers that query each other loop.
create or replace function public.can_manage_listing(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.is_admin()
    or exists (
      select 1
      from public.adoption_listings l
      left join public.providers s on s.id = l.shelter_id
      where l.id = p_listing_id
        and (l.posted_by = auth.uid() or s.owner_user_id = auth.uid())
    ),
    false
  );
$$;
grant execute on function public.can_manage_listing(uuid) to anon, authenticated, service_role;

drop policy if exists "adoption_applications_select_authorized" on public.adoption_applications;
create policy "adoption_applications_select_authorized"
  on public.adoption_applications for select
  using (applicant_id = auth.uid() or public.can_manage_listing(listing_id));

drop policy if exists "adoption_handovers_select_authorized" on public.adoption_handovers;
create policy "adoption_handovers_select_authorized"
  on public.adoption_handovers for select
  using (
    from_user_id = auth.uid()
    or to_user_id = auth.uid()
    or public.can_manage_listing(listing_id)
  );

CREATE OR REPLACE FUNCTION public.decide_adoption_application(p_application_id uuid, p_approve boolean, p_note text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_app public.adoption_applications%rowtype;
  v_listing public.adoption_listings%rowtype;
  v_handover_id uuid;
begin
  select * into v_app
  from public.adoption_applications
  where id = p_application_id
  for update;

  if not found then
    raise exception 'Adoption application not found: %', p_application_id;
  end if;

  select * into v_listing
  from public.adoption_listings
  where id = v_app.listing_id
  for update;

  if not found then
    raise exception 'Listing not found for application: %', p_application_id;
  end if;

  -- Permission: the listing's poster, its own shelter, or an admin
  if not coalesce(
    v_listing.posted_by = auth.uid() or
    public.is_admin() or
    (v_listing.shelter_id is not null and exists (
      select 1 from public.providers p
      where p.id = v_listing.shelter_id and p.owner_user_id = auth.uid()
    )),
    false
  ) then
    raise exception 'Unauthorized: Only the listing poster, shelter staff, or admin can decide applications';
  end if;

  if v_app.status not in ('submitted', 'under_review') then
    raise exception 'Cannot review application with status %', v_app.status;
  end if;

  if p_approve then
    -- Update application status
    update public.adoption_applications
    set status = 'approved',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        decision_note = p_note,
        updated_at = now()
    where id = p_application_id;

    -- Update listing status to reserved
    update public.adoption_listings
    set status = 'reserved',
        updated_at = now()
    where id = v_listing.id;

    -- Create or update handover record
    insert into public.adoption_handovers (
      listing_id,
      application_id,
      pet_id,
      from_user_id,
      to_user_id
    ) values (
      v_listing.id,
      p_application_id,
      v_listing.pet_id,
      v_listing.posted_by,
      v_app.applicant_id
    )
    on conflict (listing_id) do update
      set application_id = excluded.application_id,
          to_user_id = excluded.to_user_id,
          giver_confirmed_at = null,
          adopter_confirmed_at = null,
          completed_at = null
    returning id into v_handover_id;

    return true;
  else
    -- Reject application
    update public.adoption_applications
    set status = 'rejected',
        reviewed_by = auth.uid(),
        reviewed_at = now(),
        decision_note = p_note,
        updated_at = now()
    where id = p_application_id;

    return false;
  end if;
end;
$function$;
