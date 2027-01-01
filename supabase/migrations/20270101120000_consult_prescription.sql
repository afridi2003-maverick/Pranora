-- ============================================================
-- A prescription for an online consultation is written during its call
--
-- The record did not say which consultation it came from, and a vet could write one for an online
-- patient at any later time. It now names the consultation, and medicines can be added only while
-- the call is on. Visits at the clinic or at home work as before.
-- ============================================================

alter table public.medical_records
  add column if not exists consultation_id uuid references public.online_consultations(id) on delete set null;
comment on column public.medical_records.consultation_id is
  'The online consultation during whose call the vet wrote this record';
create index if not exists medical_records_consultation_id_fk_idx
  on public.medical_records (consultation_id);

/** The signed-in vet is holding this consultation, about this animal, now. */
create or replace function public.is_consult_in_call(p_consultation_id uuid, p_pet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.online_consultations oc
    join public.vets v on v.id = oc.vet_id
    where oc.id = p_consultation_id
      and oc.pet_id = p_pet_id
      and oc.status = 'in_call'
      and v.user_id = auth.uid()
      and v.verification = 'verified'
  );
$$;

/** Medicines may be added: during the call, or for an animal with a booked visit. */
create or replace function public.can_prescribe_for_record(p_record_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.medical_records mr
    where mr.id = p_record_id
      and mr.created_by = auth.uid()
      and case
        when mr.consultation_id is not null
          then public.is_consult_in_call(mr.consultation_id, mr.pet_id)
        else exists (
          select 1 from public.bookings b
          where b.pet_id = mr.pet_id
            and b.status in ('pending', 'confirmed', 'in_progress', 'completed')
            and public.can_manage_booking(b.location_id, b.vet_id)
        )
      end
  );
$$;

revoke all on function public.is_consult_in_call(uuid, uuid) from public, anon;
revoke all on function public.can_prescribe_for_record(uuid) from public, anon;
grant execute on function public.is_consult_in_call(uuid, uuid) to authenticated, service_role;
grant execute on function public.can_prescribe_for_record(uuid) to authenticated, service_role;

-- As before, and a named consultation must be the one in the call now
drop policy "medical_records: vet adds" on public.medical_records;
create policy "medical_records: vet adds" on public.medical_records for insert to authenticated
  with check (has_role('vet') and created_by = auth.uid() and can_treat_pet(pet_id)
    and (consultation_id is null or is_consult_in_call(consultation_id, pet_id)));

drop policy "medical_records: vet edits before issue" on public.medical_records;
create policy "medical_records: vet edits before issue" on public.medical_records for update to authenticated
  using (has_role('vet') and created_by = auth.uid() and not record_has_medicines(id))
  with check (has_role('vet') and created_by = auth.uid() and can_treat_pet(pet_id)
    and (consultation_id is null or is_consult_in_call(consultation_id, pet_id)));

drop policy "prescriptions: vet issues once" on public.prescriptions;
create policy "prescriptions: vet issues once" on public.prescriptions for insert to authenticated
  with check (has_role('vet') and not record_has_medicines(medical_record_id)
    and can_prescribe_for_record(medical_record_id));
