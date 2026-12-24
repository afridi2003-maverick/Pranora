-- ============================================================
-- Online payment for online consultations
--
-- A consultation waited for a payment that nothing could take, so it was never confirmed
-- and its call never opened.
-- ============================================================

alter table public.payments
  add column if not exists consultation_id uuid references public.online_consultations(id) on delete set null;
alter table public.payments drop constraint if exists payments_target_check;
alter table public.payments add constraint payments_target_check
  check (booking_id is not null or order_id is not null or consultation_id is not null);
create index if not exists payments_consultation_id_fk_idx on public.payments (consultation_id);

create or replace function public.init_consult_online_payment(
  p_consultation_id uuid,
  p_method public.payment_method
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_consult public.online_consultations;
  v_tran_id text;
  v_payment_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required to initiate payment';
  end if;
  if p_method = 'cash' then
    raise exception 'Online consultations are paid online';
  end if;

  select * into v_consult from public.online_consultations
  where id = p_consultation_id and owner_user_id = v_uid
  for update;
  if not found then
    raise exception 'Consultation not found';
  end if;
  if v_consult.status <> 'pending_payment' or v_consult.payment_status <> 'pending' then
    raise exception 'This consultation cannot be paid for';
  end if;
  if v_consult.scheduled_at < now() - interval '30 minutes' then
    raise exception 'The time of this consultation has passed';
  end if;
  if v_consult.fee_bdt <= 0 then
    raise exception 'Invalid consultation fee';
  end if;

  v_tran_id := 'PRN-ONL-' || to_char(now(), 'YYMMDDHH24MISS') || '-'
    || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  insert into public.payments (consultation_id, user_id, amount, currency, method, status, gateway, gateway_tran_id)
  values (v_consult.id, v_uid, v_consult.fee_bdt, 'BDT', p_method, 'pending', 'sslcommerz', v_tran_id)
  returning id into v_payment_id;

  return jsonb_build_object(
    'success', true, 'paymentId', v_payment_id, 'transactionId', v_tran_id,
    'amount', v_consult.fee_bdt, 'currency', 'BDT', 'method', p_method
  );
end;
$$;

revoke execute on function public.init_consult_online_payment(uuid, public.payment_method) from public, anon;
grant execute on function public.init_consult_online_payment(uuid, public.payment_method) to authenticated, service_role;

-- Only the server and admins can change a payment's status, so the consultation follows it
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

  v_reason := case
    when v_consult.payment_status = 'paid' then 'Paid more than once'
    when v_consult.status <> 'pending_payment' then 'Payment received after cancellation'
    when v_consult.scheduled_at < now() - interval '60 minutes' then 'Payment received after the call time'
  end;
  if v_reason is not null then
    update public.payments
    set refund_status = 'requested', refund_amount = amount, refund_reason = v_reason
    where id = new.id;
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

revoke execute on function public.sync_consult_payment() from public, anon, authenticated;

drop trigger if exists trg_sync_consult_payment on public.payments;
create trigger trg_sync_consult_payment
  after update of status on public.payments
  for each row
  when (new.consultation_id is not null and new.status is distinct from old.status
        and new.status in ('paid', 'refunded'))
  execute function public.sync_consult_payment();
