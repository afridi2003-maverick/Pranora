-- Only pet owners may report a lost pet. Everyone signed in may still report the other kinds.

drop policy if exists "animal_reports_insert_authenticated" on public.animal_reports;
create policy "animal_reports_insert_authenticated"
  on public.animal_reports for insert
  with check (
    (select auth.uid()) = reporter_id
    and (kind <> 'lost' or (select public.has_role('owner')))
    and (pet_id is null or exists (
      select 1 from public.pets p
      where p.id = pet_id and p.owner_id = (select auth.uid())
    ))
  );

-- Otherwise a report of another kind could be turned into a lost one afterwards
drop policy if exists "animal_reports_update_authorized" on public.animal_reports;
create policy "animal_reports_update_authorized"
  on public.animal_reports for update
  using (
    (reporter_id = (select auth.uid()) and status = 'submitted')
    or (select public.is_admin())
    or (select public.has_role('shelter'))
  )
  with check (
    (
      reporter_id = (select auth.uid())
      and status = 'submitted'
      and (kind <> 'lost' or (select public.has_role('owner')))
    )
    or (select public.is_admin())
    or (select public.has_role('shelter'))
  );
