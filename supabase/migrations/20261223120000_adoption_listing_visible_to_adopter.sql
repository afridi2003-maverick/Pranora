-- After an adoption finishes, the listing becomes 'adopted' and the adopter could no
-- longer read it, so their handover and follow-up pages had no pet to show.
-- Let the two people in a handover keep reading its listing.
drop policy if exists "adoption_listings_select_handover_party" on public.adoption_listings;
create policy "adoption_listings_select_handover_party"
  on public.adoption_listings for select
  using (
    exists (
      select 1 from public.adoption_handovers h
      where h.listing_id = adoption_listings.id
        and auth.uid() in (h.from_user_id, h.to_user_id)
    )
  );
