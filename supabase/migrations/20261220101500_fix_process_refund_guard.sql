-- Forward-fix migration for BUG-15
-- Guard process_payment_refund against non-paid or already-refunded payments.

create or replace function public.process_payment_refund(
  p_payment_id uuid,
  p_action text, -- 'approved' | 'rejected' | 'processed'
  p_admin_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid;
  v_payment record;
  v_new_status text;
  v_ref_tran text;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Unauthorized: Only administrators can process refunds';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;

  if not found then
    raise exception 'Payment not found: %', p_payment_id;
  end if;

  if v_payment.refund_status = 'processed' or v_payment.status = 'refunded' then
    raise exception 'Refund has already been processed for payment %', p_payment_id;
  end if;

  if p_action = 'approved' or p_action = 'processed' then
    if v_payment.status <> 'paid' then
      raise exception 'Only paid transactions can be refunded (current status: %)', v_payment.status;
    end if;

    v_new_status := 'processed';
    v_ref_tran := 'REF-' || to_char(now(), 'YYMMDD') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

    update public.payments
    set status = 'refunded',
        refund_status = 'processed',
        refund_admin_note = p_admin_note,
        refunded_at = now(),
        refund_tran_id = v_ref_tran,
        updated_at = now()
    where id = p_payment_id;

    if v_payment.booking_id is not null then
      update public.bookings
      set payment_status = 'refunded',
          status = 'cancelled_by_provider',
          updated_at = now()
      where id = v_payment.booking_id;
    end if;

  elsif p_action = 'rejected' then
    v_new_status := 'rejected';

    update public.payments
    set refund_status = 'rejected',
        refund_admin_note = p_admin_note,
        updated_at = now()
    where id = p_payment_id;
  else
    raise exception 'Invalid refund action: %', p_action;
  end if;

  return jsonb_build_object(
    'success', true,
    'paymentId', p_payment_id,
    'refundStatus', v_new_status,
    'refundTranId', v_ref_tran,
    'action', p_action
  );
end;
$$;
