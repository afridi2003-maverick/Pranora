-- A payment is completed only with the amount and currency the gateway confirmed.
-- Providers earn once a paid visit is completed or a paid order is delivered. Nothing
-- wrote to the earnings ledger before, so providers could never be paid out.

create or replace function public.verify_and_complete_payment(
  p_gateway_tran_id text,
  p_val_id text,
  p_raw_response jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payments%rowtype;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Unauthorized: payment verification must be performed server-side';
  end if;
  if nullif(btrim(coalesce(p_val_id, '')), '') is null then
    raise exception 'Validation ID (val_id) is required';
  end if;

  select * into v_payment from public.payments
  where gateway_tran_id = p_gateway_tran_id
  for update;
  if not found then
    raise exception 'Payment transaction not found for tran_id: %', p_gateway_tran_id;
  end if;

  if v_payment.status = 'paid' then
    return jsonb_build_object('success', true, 'paymentId', v_payment.id, 'status', 'paid');
  end if;
  if v_payment.status = 'refunded' then
    raise exception 'Cannot verify a refunded payment';
  end if;

  if (p_raw_response->>'amount')::numeric is distinct from v_payment.amount
     or p_raw_response->>'currency' is distinct from v_payment.currency then
    raise exception 'Payment does not match: expected % %, gateway confirmed % %',
      v_payment.amount, v_payment.currency, p_raw_response->>'amount', p_raw_response->>'currency';
  end if;

  update public.payments
  set status = 'paid',
      gateway_val_id = p_val_id,
      bank_tran_id = p_raw_response->>'bank_tran_id',
      card_type = p_raw_response->>'card_type',
      card_brand = p_raw_response->>'card_brand',
      raw_response = p_raw_response,
      updated_at = now()
  where id = v_payment.id;

  update public.bookings
  set payment_status = 'paid',
      payment_method = v_payment.method,
      status = case when status = 'pending' then 'confirmed' else status end,
      updated_at = now()
  where id = v_payment.booking_id and payment_status <> 'paid';
  if not found and v_payment.booking_id is not null then
    -- Someone paid twice for the same visit
    update public.payments
    set refund_status = 'requested', refund_amount = amount, refund_reason = 'Paid more than once'
    where id = v_payment.id;
  end if;

  update public.orders
  set payment_status = 'paid',
      payment_method = v_payment.method,
      status = case when status = 'placed' then 'confirmed' else status end,
      updated_at = now()
  where id = v_payment.order_id and payment_status <> 'paid';
  if not found and v_payment.order_id is not null then
    update public.payments
    set refund_status = 'requested', refund_amount = amount, refund_reason = 'Paid more than once'
    where id = v_payment.id;
  end if;

  -- Money that arrives after a cancellation is owed back to the customer
  update public.payments p
  set refund_status = 'requested',
      refund_amount = p.amount,
      refund_reason = 'Payment received after cancellation',
      updated_at = now()
  where p.id = v_payment.id
    and (
      exists (select 1 from public.bookings b where b.id = p.booking_id
              and b.status::text in ('cancelled_by_owner', 'cancelled_by_provider', 'expired'))
      or exists (select 1 from public.orders o where o.id = p.order_id and o.status = 'cancelled')
    );

  return jsonb_build_object(
    'success', true,
    'paymentId', v_payment.id,
    'bookingId', v_payment.booking_id,
    'orderId', v_payment.order_id,
    'transactionId', p_gateway_tran_id,
    'status', 'paid',
    'amount', v_payment.amount
  );
end;
$$;

revoke execute on function public.verify_and_complete_payment(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.verify_and_complete_payment(text, text, jsonb) to service_role;

-- One earning per payment
create unique index if not exists provider_earnings_one_per_payment
  on public.provider_earnings_ledger (payment_id) where payment_id is not null;

create or replace function public.record_provider_earning()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_provider_id uuid;
  v_booking_id uuid;
  v_order_id uuid;
  v_earned boolean;
begin
  if tg_table_name = 'bookings' then
    v_booking_id := new.id;
    v_earned := new.status = 'completed' and new.payment_status = 'paid';
    select provider_id into v_provider_id from public.provider_locations where id = new.location_id;
  else
    v_order_id := new.id;
    v_earned := new.status = 'delivered' and new.payment_status = 'paid';
    v_provider_id := new.provider_id;
  end if;

  if v_earned and v_provider_id is not null then
    -- Cash is collected by the provider, so only gateway payments are owed to them
    insert into public.provider_earnings_ledger
      (provider_id, booking_id, payment_id, gross_amount, platform_fee, net_amount)
    select v_provider_id, v_booking_id, p.id, p.amount,
           round(p.amount * 0.10, 2), p.amount - round(p.amount * 0.10, 2)
    from public.payments p
    where p.status = 'paid' and p.refund_status in ('none', 'rejected')
      and (p.booking_id = v_booking_id or p.order_id = v_order_id)
    on conflict do nothing;
  elsif new.payment_status = 'refunded' then
    delete from public.provider_earnings_ledger l
    using public.payments p
    where l.payment_id = p.id and not l.is_settled
      and (p.booking_id = v_booking_id or p.order_id = v_order_id);
  end if;
  return null;
end;
$$;

revoke execute on function public.record_provider_earning() from public, anon, authenticated;

drop trigger if exists trg_record_provider_earning on public.bookings;
create trigger trg_record_provider_earning
  after update of status, payment_status on public.bookings
  for each row execute function public.record_provider_earning();

drop trigger if exists trg_record_provider_earning on public.orders;
create trigger trg_record_provider_earning
  after update of status, payment_status on public.orders
  for each row execute function public.record_provider_earning();
