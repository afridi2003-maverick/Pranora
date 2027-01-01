-- ============================================================
-- The vet closes an online consultation whose owner never joined
--
-- Such a consultation stayed 'confirmed' for good. It now ends as 'cancelled', which every other
-- rule already treats as closed (calls, free times, earnings), and owner_absent_at says why.
-- ============================================================

alter table public.online_consultations add column if not exists owner_absent_at timestamptz;
comment on column public.online_consultations.owner_absent_at is
  'Set by mark_consult_owner_absent: the vet waited, and the owner never joined the call';

/** Returns true when the fee was paid online and an admin now has to decide about it. */
create or replace function public.mark_consult_owner_absent(p_consultation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_consult public.online_consultations;
  v_paid boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  -- join_call takes the same lock, so an owner who joins at this moment is seen
  select c.* into v_consult
  from public.online_consultations c
  join public.vets v on v.id = c.vet_id
  where c.id = p_consultation_id and v.user_id = v_uid and v.verification = 'verified'
  for update of c;
  if not found then
    raise exception 'consult_not_found' using errcode = '42501';
  end if;
  if v_consult.status <> 'confirmed' then
    raise exception 'consult_not_open';
  end if;
  -- Keep in step with canMarkConsultAbsent in packages/api
  if now() < v_consult.scheduled_at + interval '15 minutes' then
    raise exception 'consult_too_early';
  end if;
  if exists (
    select 1 from public.call_sessions
    where consultation_id = v_consult.id and owner_joined_at is not null
  ) then
    raise exception 'consult_owner_joined';
  end if;

  update public.online_consultations
  set status = 'cancelled', owner_absent_at = now(), updated_at = now()
  where id = v_consult.id;
  update public.call_sessions
  set status = 'missed', ended_at = coalesce(ended_at, now()), updated_at = now()
  where consultation_id = v_consult.id and status = 'pending';

  -- The vet kept the time free, so nothing is paid back on its own: an admin decides
  update public.payments
  set refund_status = 'requested', refund_amount = amount,
      refund_reason = 'The owner did not join the call', updated_at = now()
  where consultation_id = v_consult.id and status = 'paid' and refund_status = 'none';
  v_paid := found;

  insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
  values (
    v_consult.owner_user_id,
    'আপনি অনলাইন পরামর্শে যোগ দেননি', 'You missed your online consultation',
    case when v_paid
      then 'চিকিৎসক অপেক্ষা করে পরামর্শটি বন্ধ করেছেন। আপনার দেওয়া ফি নিয়ে আমাদের টিম সিদ্ধান্ত নেবে।'
      else 'চিকিৎসক অপেক্ষা করে পরামর্শটি বন্ধ করেছেন। দরকার হলে নতুন সময় বুক করুন।' end,
    case when v_paid
      then 'The vet waited and then closed it. Our team will decide about the fee you paid.'
      else 'The vet waited and then closed it. Book a new time if you still need one.' end,
    jsonb_build_object('type', 'consult_owner_absent', 'consultationId', v_consult.id), 'in_app'
  );
  return v_paid;
end;
$$;

revoke all on function public.mark_consult_owner_absent(uuid) from public, anon;
grant execute on function public.mark_consult_owner_absent(uuid) to authenticated, service_role;

-- As before, and the vet still sees the name of an owner who did not join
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
      from public.online_consultations oc
      join public.vets v on v.id = oc.vet_id
      where oc.owner_user_id = p_person
        and v.user_id = auth.uid()
        and (
          oc.status in ('confirmed', 'in_call', 'completed')
          or oc.owner_absent_at is not null
          or (oc.status = 'pending_payment' and oc.scheduled_at > now() - interval '1 day')
        )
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
