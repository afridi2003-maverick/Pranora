-- Online consultations had no link to vets, so the API could not join the two and the
-- "my consultations" list always failed. NOT VALID keeps old rows from blocking the change.
alter table public.online_consultations
  add constraint online_consultations_vet_id_fkey
  foreign key (vet_id) references public.vets(id) on delete restrict not valid;

alter table public.medical_records
  add constraint medical_records_booking_id_fkey
  foreign key (booking_id) references public.bookings(id) on delete set null not valid;

alter table public.vaccinations
  add constraint vaccinations_booking_id_fkey
  foreign key (booking_id) references public.bookings(id) on delete set null not valid;

create index if not exists online_consultations_vet_id_fk_idx on public.online_consultations (vet_id);
create index if not exists medical_records_booking_id_fk_idx on public.medical_records (booking_id);
create index if not exists vaccinations_booking_id_fk_idx on public.vaccinations (booking_id);
