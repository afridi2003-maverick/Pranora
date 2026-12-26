-- 1. An issued prescription cannot be changed
-- The app saves the record first and its medicines right after, in one insert.
create or replace function public.record_has_medicines(p_record_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
     and exists (select 1 from prescriptions where medical_record_id = p_record_id)
$$;
revoke all on function public.record_has_medicines(uuid) from public, anon;
grant execute on function public.record_has_medicines(uuid) to authenticated;

drop policy "medical_records: vet manages own" on public.medical_records;
create policy "medical_records: vet reads own" on public.medical_records for select to authenticated
  using (has_role('vet') and created_by = auth.uid());
create policy "medical_records: vet adds" on public.medical_records for insert to authenticated
  with check (has_role('vet') and created_by = auth.uid() and can_treat_pet(pet_id));
create policy "medical_records: vet edits before issue" on public.medical_records for update to authenticated
  using (has_role('vet') and created_by = auth.uid() and not record_has_medicines(id))
  with check (has_role('vet') and created_by = auth.uid() and can_treat_pet(pet_id));
create policy "medical_records: vet deletes before issue" on public.medical_records for delete to authenticated
  using (has_role('vet') and created_by = auth.uid() and not record_has_medicines(id));

drop policy "prescriptions: vet manages via record" on public.prescriptions;
create policy "prescriptions: vet reads via record" on public.prescriptions for select to authenticated
  using (has_role('vet') and exists (select 1 from medical_records mr
         where mr.id = medical_record_id and mr.created_by = auth.uid()));
create policy "prescriptions: vet issues once" on public.prescriptions for insert to authenticated
  with check (has_role('vet') and not record_has_medicines(medical_record_id)
         and exists (select 1 from medical_records mr
         where mr.id = medical_record_id and mr.created_by = auth.uid()));

-- 2. Licence or ID number with an application, and applying again
alter table public.user_roles add column licence_number text
  check (char_length(licence_number) between 3 and 40);

create or replace function public.reapply_for_role(p_role user_role, p_licence_number text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_signed_in';
  end if;
  update user_roles
     set status = 'pending', verified_by = null, verified_at = null, review_note = null,
         licence_number = coalesce(nullif(trim(p_licence_number), ''), licence_number)
   where user_id = v_uid and role = p_role and status = 'rejected'
     and role not in ('owner', 'admin', 'superadmin');
  if not found then
    raise exception 'nothing_to_reapply';
  end if;
end $$;
revoke all on function public.reapply_for_role(user_role, text) from public, anon;
grant execute on function public.reapply_for_role(user_role, text) to authenticated;

-- 3. Private documents: the owner adds and reads, admins read
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
create policy "documents: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents: read own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));
