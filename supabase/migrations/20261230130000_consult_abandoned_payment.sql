-- ============================================================
-- An online payment that was started and never finished stops blocking the vet
--
-- The gateway does not always say that a buyer left its page, so such a payment stays 'pending'
-- for good and the vet could never accept. It now holds the consultation for 30 minutes. Money
-- that still arrives later is recorded, and goes back when the vet has accepted in the meantime.
-- ============================================================

-- The vet cannot read payments, so the website and the app take the answer from here
alter table public.online_consultations add column if not exists online_payment_until timestamptz;
comment on column public.online_consultations.online_payment_until is
  'Until when an online payment in progress keeps the vet from accepting. Set by trigger.';

create or replace function public.hold_consult_for_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.online_consultations
  set online_payment_until = (
    select max(created_at) + interval '30 minutes' from public.payments
    where consultation_id = new.consultation_id and status = 'pending'
  )
  where id = new.consultation_id;
  return null;
end;
$$;
revoke all on function public.hold_consult_for_payment() from public, anon, authenticated;

drop trigger if exists trg_hold_consult_for_payment on public.payments;
create trigger trg_hold_consult_for_payment
  after insert or update of status on public.payments
  for each row when (new.consultation_id is not null)
  execute function public.hold_consult_for_payment();

-- Payments that were started before this
update public.online_consultations c
set online_payment_until = p.started_at + interval '30 minutes'
from (
  select consultation_id, max(created_at) as started_at from public.payments
  where consultation_id is not null and status = 'pending'
  group by consultation_id
) p
where p.consultation_id = c.id and c.status = 'pending_payment';

-- As before, except that a pending payment only counts until online_payment_until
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

  -- The lock also makes a payment that starts or arrives at this moment wait for the answer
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
  -- Keep both times in step with consultAcceptState
  if v_consult.scheduled_at < now() - interval '30 minutes' then
    raise exception 'consult_time_passed';
  end if;
  if v_consult.payment_status <> 'pending' or v_consult.online_payment_until > now() or exists (
    select 1 from public.payments where consultation_id = v_consult.id and status = 'paid'
  ) then
    raise exception 'consult_payment_started';
  end if;

  update public.online_consultations
  set status = 'confirmed', updated_at = now()
  where id = v_consult.id;

  insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
  values (
    v_consult.owner_user_id,
    'চিকিৎসক আপনার অনলাইন পরামর্শ গ্রহণ করেছেন', 'Your vet accepted the online consultation',
    'ফি সরাসরি চিকিৎসককে দিন। নির্ধারিত সময়ের ১০ মিনিট আগে কল খুলবে।',
    'Pay the fee directly to the vet. The call opens 10 minutes before its time.',
    jsonb_build_object('type', 'consult_accepted', 'consultationId', v_consult.id), 'in_app'
  );
end;
$$;
revoke all on function public.accept_consultation(uuid) from public, anon;
grant execute on function public.accept_consultation(uuid) to authenticated, service_role;

-- As before, plus the payment that arrives after the vet accepted: the fee already goes to the
-- vet directly, so the online one is sent back and the owner is told
create or replace function public.sync_consult_payment()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_consult public.online_consultations;
  v_vet_user uuid;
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
    when v_consult.scheduled_at < now() - interval '60 minutes' then 'Payment received after the call time'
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

  update public.online_consultations
  set payment_status = 'paid', status = 'confirmed', transaction_id = new.gateway_tran_id, updated_at = now()
  where id = v_consult.id;

  select user_id into v_vet_user from public.vets where id = v_consult.vet_id;
  if v_vet_user is not null then
    insert into public.notifications (user_id, title_bn, title_en, body_bn, body_en, data, channel)
    values (
      v_vet_user, 'নতুন অনলাইন পরামর্শ', 'New online consultation',
      'একটি অনলাইন পরামর্শ নিশ্চিত হয়েছে। ড্যাশবোর্ডে সময় দেখুন।',
      'An online consultation is confirmed. See the time on your dashboard.',
      jsonb_build_object('type', 'consult_confirmed', 'consultationId', v_consult.id), 'in_app'
    );
  end if;
  return null;
end;
$$;
revoke all on function public.sync_consult_payment() from public, anon, authenticated;
