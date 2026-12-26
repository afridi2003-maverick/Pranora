-- Deleting a pet only sets deleted_at. Postgres also checks the changed row against the read
-- policies, and all of them hid deleted pets, so every delete was refused. Owners may now read
-- their own deleted pets; the app leaves them out of its lists.
create policy "pets: owner reads own"
  on public.pets for select to authenticated
  using (owner_id = auth.uid());
