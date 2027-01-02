-- ============================================================
-- An online consultation is paid in advance, and the vet accepts it after that
--
-- The owner asks for a time and pays the vet's fee online. Only then does the request reach the vet.
-- Accepting confirms it, and the fee shows as held in the vet's earnings. It can be withdrawn once
-- the visit is completed, as record_provider_earning already does. When the vet declines, or the
-- owner cancels, the fee becomes a refund request for an admin.
--
-- An unpaid request keeps its time for 30 minutes, or for as long as a payment is in progress.
-- Consultations that were accepted before this, with the fee still owed to the vet, stay as they are.
-- ============================================================

/** True when nobody paid for this request in time, so its time can be given to someone else. */
create or replace function public.consult_hold_over(p_consult public.online_consultations)
returns boolean
language sql
stable
set search_path = public
as $$
  select p_consult.status = 'pending_payment'
    and p_consult.payment_status = 'pending'
    and p_consult.fee_bdt > 0
    and p_consult.created_at <= now() - interval '30 minutes'
    and coalesce(p_consult.online_payment_until <= now(), true)
$$;
revoke all on function public.consult_hold_over(public.online_consultations) from public, anon, authenticated;

-- The vet hears of a request once it is paid, or at once when it costs nothing
drop trigger if exists trg_notify_consult_requested on public.online_consultations;
create trigger trg_notify_consult_requested
  after insert or update of payment_status on public.online_consultations
  for each row when (new.status = 'pending_payment' and (new.payment_status = 'paid' or new.fee_bdt = 0))
  execute function public.notify_consult_requested();

-- As before, but the fee has to be paid first
create or replace function public.accept_consultation(p_consultation_id uuid)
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

  -- The lock also makes a payment that arrives at this moment wait for the answer
  select c.* into v_consult
  from public.online_consultations c
  join public.vets v on v.id = c.vet_id
  where c.id = p_consultation_id and v.user_id = v_uid and v.verification = 'verified'
  for update of c;
  -- The same answer for a missing consultation and for someone else's
  if not found then
    raise exception 'consult_not_found' using errcode = '42501';
  end if;
  if exists (
    select 1 from public.profiles
    where id = v_uid and (is_blocked or account_status <> 'active')
  ) then
    raise exception 'account_blocked' using errcode = '42501';
  end if;
  if v_consult.status <> 'pending_payment' then
    raise exception 'consult_not_waiting';
  end if;
  -- Keep the time in step with consultAcceptState
  if v_consult.scheduled_at < now() - interval '30 minutes' then
    raise exception 'consult_time_passed';
  end if;
  if v_consult.payment_status <> 'paid' and v_consult.fee_bdt > 0 then
    raise exception 'consult_not_paid';
  end if;

  update public.online_consultations
  set status = 'confirmed', updated_at = now()
  where id = v_consult.id;

  insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
  values (
    v_consult.owner_user_id,
    'চিকিৎসক আপনার অনলাইন পরামর্শ গ্রহণ করেছেন', 'Your vet accepted the online consultation',
    'নির্ধারিত সময়ের ১০ মিনিট আগে কল খুলবে।',
    'The call opens 10 minutes before its time.',
    jsonb_build_object('type', 'consult_accepted', 'consultationId', v_consult.id), 'in_app'
  );
end;
$$;
revoke all on function public.accept_consultation(uuid) from public, anon;
grant execute on function public.accept_consultation(uuid) to authenticated, service_role;

-- As before, for a paid request, and the fee goes back
create or replace function public.decline_consultation(p_consultation_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_consult public.online_consultations;
  v_refund boolean;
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
  if v_consult.payment_status <> 'paid' and v_consult.fee_bdt > 0 then
    raise exception 'consult_not_paid';
  end if;

  update public.online_consultations
  set status = 'cancelled', updated_at = now()
  where id = v_consult.id;

  -- An admin approves the refund, as with every other payment
  update public.payments
  set refund_status = 'requested', refund_amount = amount,
      refund_reason = 'The vet declined the request', updated_at = now()
  where consultation_id = v_consult.id and status = 'paid' and refund_status in ('none', 'rejected');
  v_refund := found;

  insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
  values (
    v_consult.owner_user_id,
    'চিকিৎসক অনলাইন পরামর্শের অনুরোধ ফিরিয়ে দিয়েছেন', 'The vet declined your online consultation',
    case when v_refund
      then 'আপনার দেওয়া ফি ফেরতের অনুরোধ আমাদের টিমের কাছে গেছে। অন্য সময় বা অন্য চিকিৎসক বেছে নিতে পারেন।'
      else 'অন্য সময় বা অন্য চিকিৎসক বেছে আবার অনুরোধ করুন।' end,
    case when v_refund
      then 'A refund request for the fee you paid went to our team. You can choose another time or another vet.'
      else 'Choose another time or another vet and ask again.' end,
    jsonb_build_object('type', 'consult_cancelled', 'consultationId', v_consult.id), 'in_app'
  );
end;
$$;
revoke all on function public.decline_consultation(uuid) from public, anon;
grant execute on function public.decline_consultation(uuid) to authenticated, service_role;

-- As before, and the vet also hears when a paid request is taken back before the answer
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
  if v_consult.status = 'confirmed' or v_consult.payment_status = 'paid' then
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

-- As before, except that the money no longer confirms the visit: the vet does
create or replace function public.sync_consult_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_consult public.online_consultations;
  v_reason text;
  v_accepted boolean;
begin
  select * into v_consult from public.online_consultations where id = new.consultation_id for update;
  if not found then
    return null;
  end if;

  if new.status = 'refunded' then
    -- Giving back a second payment must not cancel the visit the first one paid for
    if v_consult.transaction_id is distinct from new.gateway_tran_id then
      return null;
    end if;
    update public.online_consultations
    set payment_status = 'refunded',
        status = case when status in ('pending_payment', 'confirmed') then 'cancelled' else status end,
        updated_at = now()
    where id = v_consult.id;
    return null;
  end if;

  v_accepted := v_consult.payment_status = 'pending'
    and v_consult.status in ('confirmed', 'in_call', 'completed');
  v_reason := case
    when v_consult.payment_status = 'paid' then 'Paid more than once'
    when v_accepted then 'Paid online after the vet accepted'
    when v_consult.status <> 'pending_payment' then 'Payment received after cancellation'
    when v_consult.scheduled_at < now() - interval '30 minutes' then 'Payment received after the call time'
  end;
  if v_reason is not null then
    update public.payments
    set refund_status = 'requested', refund_amount = amount, refund_reason = v_reason
    where id = new.id;
    if v_accepted then
      insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
      values (
        v_consult.owner_user_id,
        'আপনার অনলাইন পেমেন্ট ফেরতের জন্য পাঠানো হয়েছে', 'Your online payment was sent for a refund',
        'টাকা আসার আগেই চিকিৎসক পরামর্শটি গ্রহণ করেছেন। পরামর্শ ঠিক আছে, ফি সরাসরি চিকিৎসককে দিন। অনলাইনে দেওয়া টাকা ফেরতের অনুরোধ আমাদের টিম দেখবে।',
        'The vet accepted before the money arrived. Your consultation stays booked, and you pay the fee directly to the vet. Our team will review the refund of your online payment.',
        jsonb_build_object('type', 'consult_payment_returned', 'consultationId', v_consult.id), 'in_app'
      );
    end if;
    return null;
  end if;

  -- It now waits for the vet. trg_notify_consult_requested tells them.
  update public.online_consultations
  set payment_status = 'paid', transaction_id = new.gateway_tran_id, updated_at = now()
  where id = v_consult.id;

  return null;
end;
$$;
revoke all on function public.sync_consult_payment() from public, anon, authenticated;

-- As before, and a request nobody paid for stops taking the time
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
        and not public.consult_hold_over(c)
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

-- As before, and it takes over the time of a request nobody paid for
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
  -- Closed for good, so that money which still arrives for it goes back. A payment that starts or
  -- arrives at this moment holds the row, and the time then counts as taken below.
  update public.online_consultations c
  set status = 'cancelled', updated_at = now()
  where c.vet_id = p_vet_id and c.scheduled_at = p_scheduled_at and public.consult_hold_over(c);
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
revoke all on function public.create_online_consultation(uuid, uuid, text, text, integer, timestamptz) from public, anon;
grant execute on function public.create_online_consultation(uuid, uuid, text, text, integer, timestamptz) to authenticated, service_role;

-- As before, but a request gives the vet no access to the pet or its owner until it is paid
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
          or (oc.status = 'pending_payment' and (oc.payment_status = 'paid' or oc.fee_bdt = 0)
            and oc.scheduled_at > now() - interval '1 day')
        )
        and v.user_id = auth.uid()
    );
$$;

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
          or oc.owner_absent_at is not null
          or (oc.status = 'pending_payment' and (oc.payment_status = 'paid' or oc.fee_bdt = 0)
            and oc.scheduled_at > now() - interval '1 day')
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

-- As before, and what is earned once the accepted online visits are finished
create or replace function public.get_provider_earnings_summary(
  p_provider_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid;
  v_is_owner boolean := false;
  v_gross numeric(10,2) := 0;
  v_commission numeric(10,2) := 0;
  v_net numeric(10,2) := 0;
  v_paid_out numeric(10,2) := 0;
  v_pending_payout numeric(10,2) := 0;
  v_available numeric(10,2) := 0;
  v_held numeric(10,2) := 0;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required';
  end if;

  if auth.role() <> 'service_role' and not public.is_admin() then
    select exists (
      select 1 from public.providers p
      where p.id = p_provider_id and p.owner_user_id = v_caller_id
    ) into v_is_owner;

    if not v_is_owner then
      raise exception 'Unauthorized: cannot view another provider''s earnings summary';
    end if;
  end if;

  select
    coalesce(sum(gross_amount), 0),
    coalesce(sum(platform_fee), 0),
    coalesce(sum(net_amount), 0)
  into v_gross, v_commission, v_net
  from public.provider_earnings_ledger
  where provider_id = p_provider_id;

  select coalesce(sum(net_amount), 0)
  into v_paid_out
  from public.provider_payouts
  where provider_id = p_provider_id and status = 'completed';

  select coalesce(sum(net_amount), 0)
  into v_pending_payout
  from public.provider_payouts
  where provider_id = p_provider_id and status in ('pending', 'processing');

  v_available := greatest(0, v_net - v_paid_out - v_pending_payout);

  -- Paid and accepted, but the visit is not finished. Kept apart: it cannot be withdrawn yet.
  select coalesce(sum(p.amount - round(p.amount * public.platform_fee_rate(), 2)), 0)
  into v_held
  from public.providers b
  join public.vets v on v.user_id = b.owner_user_id
  join public.online_consultations c on c.vet_id = v.id and c.status in ('confirmed', 'in_call')
  join public.payments p on p.consultation_id = c.id
    and p.status = 'paid' and p.refund_status in ('none', 'rejected')
  where b.id = p_provider_id and public.vet_provider_id(v.id) = b.id;

  return jsonb_build_object(
    'providerId', p_provider_id,
    'grossEarnings', v_gross,
    'platformCommission', v_commission,
    'netEarnings', v_net,
    'paidOut', v_paid_out,
    'pendingPayout', v_pending_payout,
    'availableBalance', v_available,
    'heldEarnings', v_held,
    'commissionRate', public.platform_fee_rate(),
    'currency', 'BDT'
  );
end;
$$;
