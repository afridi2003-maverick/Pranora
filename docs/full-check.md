# Full check: known problems

Checked on 25 December 2026, on branch `tain`. This covers the list of known problems only, not the whole software.

How it was checked: by reading the code, by opening every page in demo mode in Chrome (Bangla, 360 px wide), and by running the migrations in an in-memory copy of the database with dummy users. The real database was never used.

Severity: critical, high, medium, low. Status: **fixed**, **blocked** (what is needed is written below the table) or **not tested**. "Fixed earlier" means the problem was real once, but the code on `main` already solves it.

## Results

| # | Page or file | Steps | Expected | Actual | Severity | Status |
|---|---|---|---|---|---|---|
| 1 | `/onboarding/roles` | Sign in, press Apply on Rescuer or Veterinarian, send the form, reload | The application is saved and an admin sees it | A timer says "submitted". Nothing is saved, and the page never reads the person's real roles | critical | fixed |
| 2 | Signup, menu, `/onboarding/roles` | Create an account | The person learns that rescuers, vets, shelters and shops can apply | Nothing mentions it. The page is only linked from a "no access" message | medium | fixed |
| 3 | `/onboarding/roles` | Type a BVC or ID number in the form | The number reaches the admin | The number is thrown away. No table column a member may write holds it | medium | blocked: needs a new column, see below |
| 4 | `/provider/onboarding`, `/shelter/onboarding`, `/admin/verifications` | Register a clinic, then open its document as an admin | Upload a private file that an admin can open | Only a typed link is accepted. No private file storage exists, so "View document" stays disabled | high | blocked: needs private file storage, see below |
| 5 | `/provider/prescription` | Issue a prescription, then change it | It is locked after it is issued | The page locks it. | high | fixed earlier |
| 6 | Tables `medical_records`, `prescriptions` | As the vet who wrote it, update or delete an issued prescription through the API | Refused | The database allows it, so the lock is only on the page | high | blocked: needs new database rules, see below |
| 7 | `/provider/prescription` | Add a medicine without a dosage and issue | A message on that row | The row is marked and nothing is sent | high | fixed earlier |
| 8 | `/admin/payouts`, `/admin/refunds`, `/provider/bookings`, `/dashboard/doctor`, `/bookings` | Type a reference or reason, close, open the next item | An empty form | The form starts empty for each item | high | fixed earlier |
| 9 | `/provider/bookings` | Press "Collect cash" | A question with the booking and amount first | It asks first | high | fixed earlier |
| 10 | `/services/boarding`, `/services/grooming`, `/services/home-visit`, sitting and training booking | Open between midnight and 6 am in Dhaka | Tomorrow's date in Dhaka | Dates are worked out in UTC, so they are one day behind | medium | fixed |
| 11 | Pet birthday check in `packages/validation/src/pets.ts` | Add a pet born today between midnight and 6 am | Accepted | Refused as a future date | low | fixed |
| 12 | Mobile app: booking, services and health forms | Same as 10 | Dhaka date | UTC date | medium | fixed in code, **not tested** on a phone: no emulator here. Typecheck passes |
| 13 | `/provider/schedule` | Save a day that ends before it starts, or with a capacity of 0 | A message naming the day | It is refused with a message | medium | fixed earlier |
| 14 | `/admin/app-release` | Load the page while the request fails | An error with "Try again" | It is shown, and the form stays hidden | medium | fixed earlier |
| 15 | Dialogs that report errors with a toast | Make a save fail while a dialog is open | The error is readable | To be checked in the browser | medium | fixed. Checked with a failing request: the message shows above the dialog, which stays open |
| 16 | `/admin/users` | Type quickly while an old search is still loading | Only the newest result | Old answers are ignored | medium | fixed earlier |
| 17 | `/admin/users`, `/admin/content`, `/superadmin/audit` | Remove the last item on the last page | The page before it opens | An empty list with "page 3 of 1" | medium | fixed for users and content. Tried on the users list. The content list uses the same code and was **not tested**. Audit entries are never removed |
| 18 | `/admin/moderation` | Have more than 20 reports | All can be reached | Pages of 20, counted by the database | medium | fixed earlier |
| 19 | `/provider/bookings` | Have more than 1000 bookings | All can be reached | Pages of 20 | medium | fixed earlier |
| 20 | `/bookings` | Have more than 1000 bookings of your own | All are listed | The database stops at 1000 | low | fixed |
| 21 | Doctor pages | Own two clinics | Choose which one to work with | Always the oldest clinic | medium | fixed |
| 22 | `/admin/verifications`, role | Reject a role with a reason | The person can read the reason | It is sent in the notification | medium | fixed. The notice was refused by the database, so it was never sent. Decisions now go through the server |
| 23 | `/admin/verifications`, document | Reject a document with a reason | The person can read the reason | It is saved, but nobody is told and no page shows it | medium | fixed. The owner gets a notification with the reason |
| 24 | `/onboarding/roles` | Apply again after a rejection | Possible | The database allows one row for each role and only admins may change it | medium | blocked: needs a database function, see below |
| 25 | `/dashboard/vendor/products` | Type in the product form, then press Escape or click outside | A question before it closes | It asks first and keeps the text | medium | fixed earlier |
| 26 | `Modal` and `Toast` in `packages/ui` | Tab to the close button in Bangla | Bangla name, 48 px | English name, 32 px | medium | fixed |
| 27 | Dialogs built by hand on 9 pages | Open one, press Tab and Escape | Focus stays inside, Escape closes | Focus stays on the page behind | medium | fixed. Checked at 360 px: focus goes in, Esc closes, focus returns. The rescue photo pop-up uses the same dialog but was **not tested**, the demo has no photo |
| 28 | 11 older pages | Use a screen reader on the fields | Every field has a name, ids are unique | Repeated ids and fields without a name | medium | fixed. Scan finds no repeated id and no field without a name |
| 29 | Older pages | Measure buttons and fields | At least 48 px | 16 to 46 px | medium | already handled on touch screens: `globals.css` makes buttons and fields 48 px there, which the first scan (mouse) missed. Rescanned with touch, 0 left. With a mouse some stay smaller |
| 30 | Consumer dashboard | Open in Bangla | Bangla digits | Bangla digits | low | fixed earlier |
| 31 | Adoption, clinics, map, services, training, sitting, invoice and other older pages | Open in Bangla | Bangla digits | "1 বছর 2 মাস", "মোট 6 টি" and similar | low | fixed. Only codes, phone numbers, emails and text typed by people keep English digits |
| 32 | About 60 older files | Look at the icons | Icons from `@pranora/ui` | Emoji | low | fixed on the web. All pages scanned at 360 px in Bangla: no emoji left. The mobile app still has some |
| 33 | Adoption, pet taxi, training, livestock and other older pages | Open in Bangla | Bangla text | "male", "rabbit", "driver_assigned" and similar | low | fixed. Names, notes and medicine names stay as people typed them |
| 34 | Whole web app | Search for `window.confirm` | None | None | low | fixed earlier |

## Blocked: needs a database change

Rows 3, 4, 6 and 24 need the migration below. It is a proposal, not a migration file yet.

It was run on an in-memory Postgres with all migrations and seeds applied, never on the real
database. `can_treat_pet` was replaced by a stand-in for that test. Results:

- Before: the vet could change an issued prescription. After: change, delete and add are refused, and
  the record itself is locked. Saving a new prescription still works, and so does the clean-up when
  its medicines cannot be saved.
- A rejected person can apply again. Someone who was not rejected, a signed-out visitor and an admin
  role are refused, and nobody can approve themselves.
- A person can add and read files in their own folder only. Another person sees nothing. Admin
  reading was not tested.

After it is added, the web needs: a number field and "Apply again" in `RoleApplications.tsx`, a file
upload in both onboarding pages, and a working "View document" button.

```sql
-- 1. An issued prescription cannot be changed (row 6)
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

-- 2. Licence or ID number with an application, and applying again (rows 3 and 24)
alter table public.user_roles add column licence_number text
  check (char_length(licence_number) between 3 and 40);

create or replace function public.reapply_for_role(p_role user_role, p_licence_number text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  update user_roles
     set status = 'pending', verified_by = null, verified_at = null,
         licence_number = coalesce(nullif(trim(p_licence_number), ''), licence_number)
   where user_id = v_uid and role = p_role and status = 'rejected'
     and role not in ('owner', 'admin', 'superadmin');
  if not found then raise exception 'nothing_to_reapply'; end if;
end $$;
revoke all on function public.reapply_for_role(user_role, text) from public, anon;
grant execute on function public.reapply_for_role(user_role, text) to authenticated;

-- 3. Private documents: the owner adds and reads, admins read (row 4)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
create policy "documents: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "documents: read own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and ((storage.foldername(name))[1] = auth.uid()::text or is_admin()));
```
