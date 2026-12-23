-- ============================================================
-- Pet and medical records: only people caring for the animal
--
-- Every signed-in user could read every pet, and any vet could write medical
-- and vaccination records for an animal they had never seen.
-- ============================================================

create or replace function public.can_treat_pet(p_pet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
      select 1 from public.bookings b
      where b.pet_id = p_pet_id
        and b.status in ('pending', 'confirmed', 'in_progress', 'completed')
        and public.can_manage_booking(b.location_id, b.vet_id)
    )
    or exists (
      select 1
      from public.online_consultations oc
      join public.vets v on v.id = oc.vet_id
      where oc.pet_id = p_pet_id
        and oc.status in ('confirmed', 'in_call', 'completed')
        and v.user_id = auth.uid()
    );
$$;

create or replace function public.can_view_pet(p_pet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_treat_pet(p_pet_id)
    or exists (
      select 1 from public.pets p
      join public.providers s on s.id = p.shelter_id
      where p.id = p_pet_id and s.owner_user_id = auth.uid()
    )
    or exists (
      select 1 from public.adoption_listings al
      where al.pet_id = p_pet_id and al.status in ('available', 'reserved', 'adopted')
    )
    or exists (
      select 1 from public.rescue_cases rc
      where rc.pet_id = p_pet_id
        and (rc.assigned_rescuer_id = auth.uid() or public.has_role('shelter'::user_role))
    );
$$;

revoke all on function public.can_treat_pet(uuid) from public, anon;
revoke all on function public.can_view_pet(uuid) from public, anon;
grant execute on function public.can_treat_pet(uuid) to authenticated, service_role;
grant execute on function public.can_view_pet(uuid) to authenticated, service_role;

drop policy if exists "pets: authenticated read active" on public.pets;
create policy "pets: read when involved"
  on public.pets for select to authenticated
  using (deleted_at is null and public.can_view_pet(id));

drop policy if exists "medical_records: vet insert" on public.medical_records;
drop policy if exists "medical_records: vet manages own" on public.medical_records;
create policy "medical_records: vet manages own"
  on public.medical_records for all to authenticated
  using (public.has_role('vet'::user_role) and created_by = auth.uid())
  with check (
    public.has_role('vet'::user_role) and created_by = auth.uid() and public.can_treat_pet(pet_id)
  );

drop policy if exists "vaccinations: vet insert" on public.vaccinations;
create policy "vaccinations: vet insert"
  on public.vaccinations for insert to authenticated
  with check (public.has_role('vet'::user_role) and public.can_treat_pet(pet_id));

drop policy if exists "vaccinations: vet update given" on public.vaccinations;
create policy "vaccinations: vet update given"
  on public.vaccinations for update to authenticated
  using (public.has_role('vet'::user_role) and public.can_treat_pet(pet_id))
  with check (public.has_role('vet'::user_role) and public.can_treat_pet(pet_id));
