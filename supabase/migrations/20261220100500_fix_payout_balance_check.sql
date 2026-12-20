-- Forward-fix migration for BUG-05
-- Fix zero-balance bypass in request_provider_payout (remove `and v_available > 0`).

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

  select * into v_provider from public.providers where id = p_provider_id;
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

  if v_available < p_amount and not public.is_admin() then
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
