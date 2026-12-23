-- ============================================================
-- A vet can read the history of an animal they are treating
--
-- A vet could write records and vaccinations for a patient but read back only the
-- records they wrote themselves, and no vaccinations at all. Vets also could not see
-- the online consultations booked with them. Reading follows the same rule as writing:
-- a verified vet, and only while can_treat_pet allows it.
-- ============================================================

create policy "medical_records: treating vet reads"
  on public.medical_records for select to authenticated
  using (public.has_role('vet'::user_role) and public.can_treat_pet(pet_id));

create policy "vaccinations: treating vet reads"
  on public.vaccinations for select to authenticated
  using (public.has_role('vet'::user_role) and public.can_treat_pet(pet_id));

create policy "prescriptions: treating vet reads"
  on public.prescriptions for select to authenticated
  using (
    exists (
      select 1 from public.medical_records mr
      where mr.id = prescriptions.medical_record_id
        and public.has_role('vet'::user_role)
        and public.can_treat_pet(mr.pet_id)
    )
  );

create policy "online_consultations: vet reads own"
  on public.online_consultations for select to authenticated
  using (
    exists (
      select 1 from public.vets v
      where v.id = online_consultations.vet_id and v.user_id = auth.uid()
    )
  );
