-- ============================================================================
-- Security fix: any authenticated user could read every pet (AUDIT FIND-12)
-- ----------------------------------------------------------------------------
-- Policy "pets: authenticated read active" allowed ANY logged-in user to read
-- ALL pets, including private fields (notes, microchip_no, allergies). Replace
-- it with owner access (already covered by "pets: owner manages own") plus a
-- scoped read for the provider/vet actually handling a booking for the pet.
-- Forward-only.
-- ============================================================================

drop policy if exists "pets: authenticated read active" on public.pets;

create policy "pets: provider or vet via booking"
  on public.pets for select
  to authenticated
  using (
    deleted_at is null
    and exists (
      select 1
      from public.bookings bk
      left join public.provider_locations pl on pl.id = bk.location_id
      left join public.providers pr on pr.id = pl.provider_id
      where bk.pet_id = pets.id
        and (pr.owner_user_id = auth.uid() or bk.vet_id = auth.uid())
    )
  );
