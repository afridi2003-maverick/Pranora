-- A payout is never more than the business earned.
-- The owner could add a payout row directly, for any amount, past the balance check. Requests now only
-- come in through request_provider_payout(), and the balance is checked again when the money is sent.

drop policy if exists "provider_payouts: provider owner insert" on public.provider_payouts;

create or replace function public.request_provider_payout(
  p_provider_id uuid,
  p_amount numeric,
  p_method text,
  p_account_details jsonb,
  p_notes text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid;
  v_provider record;
  v_summary jsonb;
  v_available numeric(10,2);
  v_payout_id uuid;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Authentication required to request payout';
  end if;

  -- Locked, so two requests at the same moment cannot both count the same money
  select * into v_provider from public.providers where id = p_provider_id for update;
  if not found then
    raise exception 'Provider not found: %', p_provider_id;
  end if;

  if v_provider.owner_user_id <> v_caller_id and not public.is_admin() then
    raise exception 'Unauthorized: Only provider owner can request payout';
  end if;

  if p_amount is null or p_amount < 500 then
    raise exception 'Minimum withdrawal amount is 500 BDT';
  end if;

  v_summary := public.get_provider_earnings_summary(p_provider_id);
  v_available := coalesce((v_summary->>'availableBalance')::numeric, 0);

  if v_available < p_amount then
    raise exception 'Insufficient balance: Requested % BDT, Available % BDT', p_amount, v_available;
  end if;

  insert into public.provider_payouts (
    provider_id,
    amount,
    commission_deducted,
    net_amount,
    currency,
    status,
    payout_method,
    account_details,
    requested_by,
    notes
  ) values (
    p_provider_id,
    p_amount,
    0,
    p_amount,
    'BDT',
    'pending',
    p_method,
    coalesce(p_account_details, '{}'),
    v_caller_id,
    p_notes
  )
  returning id into v_payout_id;

  return jsonb_build_object(
    'success', true,
    'payoutId', v_payout_id,
    'providerId', p_provider_id,
    'amount', p_amount,
    'status', 'pending',
    'message', 'Payout withdrawal request registered successfully'
  );
end;
$$;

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
  v_summary jsonb;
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
    -- A refund after the request can leave less than was asked for
    perform 1 from public.providers where id = v_payout.provider_id for update;
    v_summary := public.get_provider_earnings_summary(v_payout.provider_id);
    if (v_summary->>'netEarnings')::numeric - (v_summary->>'paidOut')::numeric < v_payout.net_amount then
      raise exception 'insufficient_balance';
    end if;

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
