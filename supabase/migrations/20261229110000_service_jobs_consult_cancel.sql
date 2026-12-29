-- ============================================================
-- 1. Sitters and trainers see and answer their bookings
-- 2. Pet owners cancel an online consultation, with a refund request when it was paid
-- 3. A post an admin removed cannot be published again by its poster
-- 4. Pet taxi is switched off: nobody receives the requests yet
-- ============================================================

-- ── 1. Sitting and training bookings ────────────────────────

-- Same rules as before for the owner. Row level security lets only the owner update these
-- tables directly, so anyone else gets here through update_service_job, which checks them.
create or replace function public.guard_service_booking()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_rate integer;
  v_trainer public.trainers;
begin
  if coalesce(auth.role(), '') not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if auth.uid() is not null and auth.uid() <> old.owner_id then
      return new;
    end if;
    -- Customers can only cancel, and only before the service starts
    if (to_jsonb(new) - 'status' - 'updated_at') is distinct from (to_jsonb(old) - 'status' - 'updated_at')
       or new.status <> 'cancelled'
       or old.status not in ('pending', 'confirmed', 'cancelled') then
      raise exception 'This booking can only be cancelled before it starts';
    end if;
    return new;
  end if;

  if new.start_date < (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'The start date cannot be in the past';
  end if;
  if new.pet_id is not null and not exists (
    select 1 from public.pets where id = new.pet_id and owner_id = auth.uid() and deleted_at is null
  ) then
    raise exception 'Pet not found';
  end if;

  new.status := 'pending';
  new.payment_status := 'pending';

  if tg_table_name = 'sitting_bookings' then
    if new.duration_hours not between 1 and 720 then
      raise exception 'Invalid duration';
    end if;
    select hourly_rate into v_rate from public.sitters where id = new.sitter_id and is_verified;
    if v_rate is null then
      raise exception 'Sitter not available';
    end if;
    new.total_price := v_rate * new.duration_hours;
  else
    select * into v_trainer from public.trainers where id = new.trainer_id and is_verified;
    if v_trainer.id is null then
      raise exception 'Trainer not available';
    end if;
    new.sessions_completed := 0;
    if new.booking_mode = 'single_session' then
      new.sessions_total := 1;
      new.total_price := v_trainer.session_rate;
    else
      select sessions_count into new.sessions_total from public.training_packages where slug = new.package_type;
      if new.sessions_total is null then
        raise exception 'Training package not available';
      end if;
      new.total_price := v_trainer.package_rate;
    end if;
  end if;

  return new;
end;
$$;

/** The caller's bookings as a sitter or trainer. The owner's phone shows once a job is accepted. */
create or replace function public.get_my_service_jobs()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'isWorker',
    exists (select 1 from public.sitters where user_id = v_uid)
      or exists (select 1 from public.trainers where user_id = v_uid),
    'jobs',
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'kind', j.kind, 'id', j.id, 'service', j.service, 'startDate', j.start_date,
          'startTime', j.start_time, 'amount', j.amount, 'totalPrice', j.total_price,
          'address', j.address, 'notes', j.notes, 'status', j.status,
          'petName', p.name, 'ownerName', o.full_name,
          'ownerPhone', case when j.status in ('confirmed', 'in_progress') then o.phone end
        )
        order by j.start_date desc, j.created_at desc
      )
      from (
        select 'sitting' as kind, b.id, b.service_type as service, b.start_date, b.start_time,
               b.duration_hours as amount, b.total_price, b.address, b.notes, b.status,
               b.pet_id, b.owner_id, b.created_at
        from public.sitting_bookings b
        join public.sitters s on s.id = b.sitter_id
        where s.user_id = v_uid
        union all
        select 'training', b.id, b.package_type, b.start_date, b.preferred_time,
               b.sessions_total, b.total_price, b.address, b.pet_behavior_notes, b.status,
               b.pet_id, b.owner_id, b.created_at
        from public.training_bookings b
        join public.trainers t on t.id = b.trainer_id
        where t.user_id = v_uid
      ) j
      left join public.pets p on p.id = j.pet_id
      left join public.profiles o on o.id = j.owner_id
    ), '[]'::jsonb)
  );
end;
$$;

/** A verified sitter or trainer accepts, refuses, starts or finishes one of their bookings. */
create or replace function public.update_service_job(p_kind text, p_booking_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_old text;
  v_owner uuid;
  v_start date;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_kind = 'sitting' then
    select b.status, b.owner_id, b.start_date into v_old, v_owner, v_start
    from public.sitting_bookings b
    join public.sitters s on s.id = b.sitter_id
    where b.id = p_booking_id and s.user_id = v_uid and s.is_verified
    for update of b;
  elsif p_kind = 'training' then
    select b.status, b.owner_id, b.start_date into v_old, v_owner, v_start
    from public.training_bookings b
    join public.trainers t on t.id = b.trainer_id
    where b.id = p_booking_id and t.user_id = v_uid and t.is_verified
    for update of b;
  end if;

  -- The same answer for a missing booking and for someone else's
  if v_old is null then
    raise exception 'Booking not found' using errcode = '42501';
  end if;
  if v_owner = v_uid then
    raise exception 'You cannot answer your own booking';
  end if;
  if (v_old, p_status) not in (
    ('pending', 'confirmed'), ('pending', 'cancelled'),
    ('confirmed', 'in_progress'), ('confirmed', 'cancelled'),
    ('in_progress', 'completed')
  ) or p_status is null then
    raise exception 'This booking cannot change from % to %', v_old, p_status;
  end if;
  if p_status = 'in_progress' and v_start > (now() at time zone 'Asia/Dhaka')::date then
    raise exception 'This booking has not started yet';
  end if;

  if p_kind = 'sitting' then
    update public.sitting_bookings set status = p_status, updated_at = now() where id = p_booking_id;
  else
    update public.training_bookings
    set status = p_status,
        sessions_completed = case when p_status = 'completed' then sessions_total else sessions_completed end,
        updated_at = now()
    where id = p_booking_id;
  end if;
end;
$$;

revoke all on function public.get_my_service_jobs() from public, anon;
revoke all on function public.update_service_job(text, uuid, text) from public, anon;
grant execute on function public.get_my_service_jobs() to authenticated;
grant execute on function public.update_service_job(text, uuid, text) to authenticated;

-- Tells the other side about a new booking and about each answer
create or replace function public.notify_service_booking()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker uuid;
  v_to uuid;
  v_bn text;
  v_en text;
begin
  if tg_table_name = 'sitting_bookings' then
    select user_id into v_worker from public.sitters where id = new.sitter_id;
  else
    select user_id into v_worker from public.trainers where id = new.trainer_id;
  end if;

  if tg_op = 'INSERT' then
    v_to := v_worker;
    v_bn := 'আপনার কাছে নতুন বুকিং এসেছে। গ্রহণ করুন বা না করুন।';
    v_en := 'You have a new booking. Accept or decline it.';
  elsif new.status = 'cancelled' and auth.uid() = new.owner_id then
    v_to := v_worker;
    v_bn := 'গ্রাহক বুকিং বাতিল করেছেন।';
    v_en := 'The customer cancelled the booking.';
  else
    v_to := new.owner_id;
    v_bn := case new.status
      when 'confirmed' then 'আপনার বুকিং গ্রহণ করা হয়েছে।'
      when 'in_progress' then 'আপনার বুকিংয়ের কাজ শুরু হয়েছে।'
      when 'completed' then 'আপনার বুকিংয়ের কাজ শেষ হয়েছে।'
      when 'cancelled' then 'আপনার বুকিং বাতিল হয়েছে।'
    end;
    v_en := case new.status
      when 'confirmed' then 'Your booking was accepted.'
      when 'in_progress' then 'The work for your booking has started.'
      when 'completed' then 'The work for your booking is finished.'
      when 'cancelled' then 'Your booking was cancelled.'
    end;
  end if;

  if v_to is not null and v_en is not null then
    insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
    values (
      v_to,
      case when tg_table_name = 'sitting_bookings' then 'পেট সিটিং' else 'পেট ট্রেনিং' end,
      case when tg_table_name = 'sitting_bookings' then 'Pet sitting' else 'Pet training' end,
      v_bn, v_en,
      jsonb_build_object('type', 'service_booking', 'bookingId', new.id, 'status', new.status),
      'in_app'
    );
  end if;
  return null;
end;
$$;
revoke all on function public.notify_service_booking() from public, anon, authenticated;

create trigger trg_notify_new_sitting_booking
  after insert on public.sitting_bookings
  for each row execute function public.notify_service_booking();
create trigger trg_notify_sitting_booking_status
  after update of status on public.sitting_bookings
  for each row when (new.status is distinct from old.status)
  execute function public.notify_service_booking();
create trigger trg_notify_new_training_booking
  after insert on public.training_bookings
  for each row execute function public.notify_service_booking();
create trigger trg_notify_training_booking_status
  after update of status on public.training_bookings
  for each row when (new.status is distinct from old.status)
  execute function public.notify_service_booking();

-- ── 2. Online consultations ─────────────────────────────────

/** Cancels the caller's own consultation. True when a refund was requested. */
create or replace function public.cancel_online_consultation(p_consultation_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_consult public.online_consultations;
  v_vet_user uuid;
  v_refund boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_consult from public.online_consultations
  where id = p_consultation_id and owner_user_id = v_uid
  for update;
  if not found then
    raise exception 'Consultation not found' using errcode = '42501';
  end if;
  if v_consult.status not in ('pending_payment', 'confirmed') then
    raise exception 'This consultation can no longer be cancelled';
  end if;
  -- The vet kept this time free, so a paid call is cancelled before it begins or not at all
  if v_consult.status = 'confirmed' and v_consult.scheduled_at <= now() then
    raise exception 'The time of this consultation has passed';
  end if;

  update public.online_consultations
  set status = 'cancelled', updated_at = now()
  where id = v_consult.id;

  -- An admin approves the refund, as with bookings and orders
  update public.payments
  set refund_status = 'requested',
      refund_amount = amount,
      refund_reason = 'Cancelled after payment',
      updated_at = now()
  where consultation_id = v_consult.id and status = 'paid' and refund_status in ('none', 'rejected');
  v_refund := found;

  -- The vet only heard about it once it was paid
  if v_consult.status = 'confirmed' then
    select user_id into v_vet_user from public.vets where id = v_consult.vet_id;
    if v_vet_user is not null then
      insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
      values (
        v_vet_user, 'অনলাইন পরামর্শ বাতিল', 'Online consultation cancelled',
        'পোষা প্রাণীর মালিক একটি অনলাইন পরামর্শ বাতিল করেছেন। ড্যাশবোর্ড দেখুন।',
        'A pet owner cancelled an online consultation. See your dashboard.',
        jsonb_build_object('type', 'consult_cancelled', 'consultationId', v_consult.id), 'in_app'
      );
    end if;
  end if;
  return v_refund;
end;
$$;
revoke all on function public.cancel_online_consultation(uuid) from public, anon;
grant execute on function public.cancel_online_consultation(uuid) to authenticated;

-- ── 3. Adoption posts removed by an admin ───────────────────

create or replace function public.guard_removed_adoption_listing()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and not public.is_admin() then
    raise exception 'An admin removed this post' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_removed_adoption_listing() from public, anon, authenticated;

create trigger trg_guard_removed_adoption_listing
  before update on public.adoption_listings
  for each row when (old.status = 'removed' and new.status is distinct from old.status)
  execute function public.guard_removed_adoption_listing();

-- ── 4. Pet taxi ─────────────────────────────────────────────

update public.app_settings
set value = jsonb_set(value, '{pet_taxi}', 'false'), updated_at = now()
where key = 'feature_flags';
