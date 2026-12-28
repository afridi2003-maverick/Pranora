-- Approving a second application for the same animal replaced the first person's handover, even
-- after one side had confirmed it. Only one application per listing can be approved now; rejecting
-- still works.
-- Based on the definition in 20261223123000_people_you_deal_with.sql.
CREATE OR REPLACE FUNCTION public.decide_adoption_application(p_application_id uuid, p_approve boolean, p_note text DEFAULT NULL::text)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_app public.adoption_applications%rowtype;
  v_listing public.adoption_listings%rowtype;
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
    -- The listing row is locked above, so two approvals at the same moment also stop here
    if v_listing.status not in ('available', 'reserved') then
      raise exception 'Cannot approve: this listing is %', v_listing.status;
    end if;

    if exists (select 1 from public.adoption_handovers where listing_id = v_listing.id) then
      raise exception 'Cannot approve: someone else has already been approved for this animal';
    end if;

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

    -- Create the handover record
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
    );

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
