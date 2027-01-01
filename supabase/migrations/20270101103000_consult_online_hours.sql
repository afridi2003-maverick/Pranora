-- ============================================================
-- A vet sets the hours for online consultations, and owners book only inside them
--
-- availability_rules holds the hours at a clinic. Online consultations had no hours at all:
-- an owner could ask for any time, and two owners could ask for the same one.
-- Until a vet saves online hours, nobody can book them online.
-- ============================================================

create table public.online_consult_hours (
  id           uuid primary key default gen_random_uuid(),
  vet_id       uuid not null references public.vets(id) on delete cascade,
  weekday      smallint not null check (weekday between 0 and 6),
  start_time   time not null,
  end_time     time not null,
  slot_minutes smallint not null default 20 check (slot_minutes between 10 and 120),
  created_at   timestamptz not null default now(),
  unique (vet_id, weekday),
  check (start_time < end_time)
);

alter table public.online_consult_hours enable row level security;

-- Written only through save_online_hours
create policy "online_consult_hours: public read"
  on public.online_consult_hours for select
  using (true);

revoke insert, update, delete on public.online_consult_hours from anon, authenticated;
grant select on public.online_consult_hours to anon, authenticated, service_role;

/** Replaces the signed-in vet's online week. A day that is not listed is closed. */
create or replace function public.save_online_hours(p_hours jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_vet_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  -- The lock makes a booking at this moment wait for the new hours
  select id into v_vet_id from public.vets
  where user_id = v_uid and verification = 'verified'
  for update;
  if v_vet_id is null then
    raise exception 'Only a verified vet has online hours' using errcode = '42501';
  end if;

  delete from public.online_consult_hours where vet_id = v_vet_id;
  insert into public.online_consult_hours (vet_id, weekday, start_time, end_time, slot_minutes)
  select v_vet_id, h."weekday", h."startTime", h."endTime", h."slotMinutes"
  from jsonb_to_recordset(coalesce(p_hours, '[]'::jsonb))
    as h("weekday" smallint, "startTime" time, "endTime" time, "slotMinutes" smallint);
end;
$$;

revoke all on function public.save_online_hours(jsonb) from public, anon;
grant execute on function public.save_online_hours(jsonb) to authenticated, service_role;

/** The online times of a vet on the coming days, and whether each can still be booked. */
create or replace function public.online_consult_slots(
  p_vet_id uuid, p_from date default null, p_days integer default 1
)
returns table (starts_at timestamptz, is_available boolean)
language sql
stable
security definer
set search_path = public
as $$
  select s.starts_at,
    s.starts_at > now() and not exists (
      select 1 from public.online_consultations c
      where c.vet_id = p_vet_id
        and c.scheduled_at = s.starts_at
        and c.status <> 'cancelled'
    )
  from public.vets v
  cross join generate_series(0, least(greatest(p_days, 1), 31) - 1) n
  cross join lateral (
    select coalesce(p_from, (now() at time zone 'Asia/Dhaka')::date) + n as day
  ) d
  join public.online_consult_hours h
    on h.vet_id = v.id and h.weekday = extract(dow from d.day)
  cross join lateral (
    select (d.day + h.start_time + make_interval(mins => h.slot_minutes * k)) at time zone 'Asia/Dhaka' as starts_at
    from generate_series(
      0, (extract(epoch from h.end_time - h.start_time) / 60)::integer / h.slot_minutes - 1
    ) k
  ) s
  where v.id = p_vet_id
    and v.verification = 'verified'
    and v.online_consult
    -- The vet's own day off, or one at a clinic the vet owns
    and not exists (
      select 1
      from public.availability_exceptions e
      join public.provider_locations pl on pl.id = e.location_id
      join public.providers p on p.id = pl.provider_id
      where e.date = d.day and e.is_closed
        and (e.vet_id = v.id or (e.vet_id is null and p.owner_user_id = v.user_id))
    )
  order by s.starts_at
$$;

revoke all on function public.online_consult_slots(uuid, date, integer) from public;
grant execute on function public.online_consult_slots(uuid, date, integer)
  to anon, authenticated, service_role;

-- As before, and only for a free time inside the vet's online hours.
-- Every new consultation is a video call; p_call_mode is kept for older app versions.
create or replace function public.create_online_consultation(p_vet_id uuid, p_pet_id uuid, p_call_mode text, p_chief_complaint text, p_fee_bdt integer, p_scheduled_at timestamp with time zone)
 RETURNS online_consultations
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_user_id uuid := auth.uid();
  v_row public.online_consultations;
  v_fee integer;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- p_fee_bdt is kept for older app versions; the vet's own fee is what is charged.
  -- The lock lets only one of two owners take the same time.
  select round(consultation_fee)::integer into v_fee
  from public.vets
  where id = p_vet_id and verification = 'verified' and online_consult
  for update;
  if v_fee is null then
    raise exception 'This vet is not available for online consultation';
  end if;
  if p_scheduled_at is null or p_scheduled_at < now() - interval '5 minutes' then
    raise exception 'Consultation time cannot be in the past';
  end if;
  if not exists (
    select 1
    from public.online_consult_slots(p_vet_id, (p_scheduled_at at time zone 'Asia/Dhaka')::date, 1) s
    where s.starts_at = p_scheduled_at and s.is_available
  ) then
    raise exception 'consult_time_unavailable';
  end if;
  if p_pet_id is not null and not exists (
    select 1 from public.pets where id = p_pet_id and owner_id = v_user_id and deleted_at is null
  ) then
    raise exception 'Pet not found';
  end if;

  insert into public.online_consultations (
    owner_user_id,
    vet_id,
    pet_id,
    call_mode,
    chief_complaint,
    fee_bdt,
    scheduled_at,
    transaction_id,
    status
  )
  values (
    v_user_id,
    p_vet_id,
    p_pet_id,
    'video',
    p_chief_complaint,
    v_fee,
    p_scheduled_at,
    'ONL-' || replace(gen_random_uuid()::text, '-', ''),
    'pending_payment'
  )
  returning * into v_row;

  return v_row;
end;
$function$;

/** The vet turns down a request, which frees its time. Refused under the same rules as accepting. */
create or replace function public.decline_consultation(p_consultation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_consult public.online_consultations;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select c.* into v_consult
  from public.online_consultations c
  join public.vets v on v.id = c.vet_id
  where c.id = p_consultation_id and v.user_id = v_uid and v.verification = 'verified'
  for update of c;
  if not found then
    raise exception 'consult_not_found' using errcode = '42501';
  end if;
  if v_consult.status <> 'pending_payment' then
    raise exception 'consult_not_waiting';
  end if;
  if v_consult.payment_status <> 'pending'
     or coalesce(v_consult.online_payment_until > now(), false)
     or exists (
       select 1 from public.payments where consultation_id = v_consult.id and status = 'paid'
     ) then
    raise exception 'consult_payment_started';
  end if;

  update public.online_consultations
  set status = 'cancelled', updated_at = now()
  where id = v_consult.id;

  insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
  values (
    v_consult.owner_user_id,
    'চিকিৎসক অনলাইন পরামর্শের অনুরোধ ফিরিয়ে দিয়েছেন', 'The vet declined your online consultation',
    'অন্য সময় বা অন্য চিকিৎসক বেছে আবার অনুরোধ করুন।',
    'Choose another time or another vet and ask again.',
    jsonb_build_object('type', 'consult_cancelled', 'consultationId', v_consult.id), 'in_app'
  );
end;
$$;

revoke all on function public.decline_consultation(uuid) from public, anon;
grant execute on function public.decline_consultation(uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- A vet sees who is asking before answering, as a clinic already does for its own requests.
-- An unanswered request stops counting a day after its time.
-- ------------------------------------------------------------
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
        and (
          oc.status in ('confirmed', 'in_call', 'completed')
          or (oc.status = 'pending_payment' and oc.scheduled_at > now() - interval '1 day')
        )
        and v.user_id = auth.uid()
    );
$$;

-- As before, and the vet of an online consultation
create or replace function public.can_contact_person(p_person uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    p_person = auth.uid()
    or public.is_admin()
    or exists (
      select 1 from public.bookings b
      where b.owner_id = p_person
        and public.can_manage_booking(b.location_id, b.vet_id)
    )
    or exists (
      select 1
      from public.online_consultations oc
      join public.vets v on v.id = oc.vet_id
      where oc.owner_user_id = p_person
        and v.user_id = auth.uid()
        and (
          oc.status in ('confirmed', 'in_call', 'completed')
          or (oc.status = 'pending_payment' and oc.scheduled_at > now() - interval '1 day')
        )
    )
    or exists (
      select 1
      from public.adoption_applications a
      join public.adoption_listings l on l.id = a.listing_id
      left join public.providers s on s.id = l.shelter_id
      where a.applicant_id = p_person
        and (l.posted_by = auth.uid() or s.owner_user_id = auth.uid())
    )
    or exists (
      select 1 from public.adoption_handovers h
      where (h.from_user_id = p_person and h.to_user_id = auth.uid())
         or (h.to_user_id = p_person and h.from_user_id = auth.uid())
    ),
    false
  );
$$;
