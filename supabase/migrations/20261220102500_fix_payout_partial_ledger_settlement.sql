-- Forward-fix migration for BUG-25
-- Prevent partial provider payouts from settling all unsettled ledger rows indiscriminately.
-- Settle ledger rows cumulatively up to v_payout.net_amount in FIFO order (created_at asc).

create or replace function public.process_provider_payout(
  p_payout_id uuid,
  p_action text, -- 'completed' | 'rejected' | 'processing'
  p_reference text default null,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_admin_id uuid;
  v_payout record;
  v_ledger record;
  v_remaining numeric(10,2);
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or not public.is_admin() then
    raise exception 'Unauthorized: Only administrators can process provider payouts';
  end if;

  select * into v_payout from public.provider_payouts where id = p_payout_id for update;
  if not found then
    raise exception 'Payout record not found: %', p_payout_id;
  end if;

  if v_payout.status in ('completed', 'rejected') then
    raise exception 'Payout % is already finalized with status %', p_payout_id, v_payout.status;
  end if;

  if p_action = 'completed' then
    update public.provider_payouts
    set status = 'completed',
        transaction_reference = coalesce(p_reference, 'PO-TXN-' || to_char(now(), 'YYMMDD') || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6)),
        processed_by = v_admin_id,
        processed_at = now(),
        notes = coalesce(p_notes, notes),
        updated_at = now()
    where id = p_payout_id;

    -- Settle unsettled ledger rows cumulatively only up to v_payout.net_amount (FIFO)
    v_remaining := v_payout.net_amount;
    for v_ledger in
      select id, net_amount
      from public.provider_earnings_ledger
      where provider_id = v_payout.provider_id
        and is_settled = false
      order by created_at asc, id asc
      for update
    loop
      exit when v_remaining <= 0;
      if v_ledger.net_amount <= v_remaining then
        update public.provider_earnings_ledger
        set is_settled = true,
            payout_id = p_payout_id
        where id = v_ledger.id;
        v_remaining := v_remaining - v_ledger.net_amount;
      end if;
    end loop;

  elsif p_action = 'rejected' then
    update public.provider_payouts
    set status = 'rejected',
        processed_by = v_admin_id,
        processed_at = now(),
        notes = coalesce(p_notes, notes),
        updated_at = now()
    where id = p_payout_id;

  elsif p_action = 'processing' then
    update public.provider_payouts
    set status = 'processing',
        processed_by = v_admin_id,
        notes = coalesce(p_notes, notes),
        updated_at = now()
    where id = p_payout_id;
  else
    raise exception 'Invalid payout action: %', p_action;
  end if;

  return jsonb_build_object(
    'success', true,
    'payoutId', p_payout_id,
    'status', p_action,
    'reference', p_reference
  );
end;
$$;
