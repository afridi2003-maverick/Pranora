-- Forward-fix migration for BUG-14
-- Restrict direct provider_payouts inserts to pending status and enforce
-- caller ownership/admin authorization in get_provider_earnings_summary.

drop policy if exists "provider_payouts: provider owner insert" on public.provider_payouts;
create policy "provider_payouts: provider owner insert"
  on public.provider_payouts
  for insert
  to authenticated
  with check (
    public.is_admin() or
    (
      status = 'pending'
      and processed_by is null
      and processed_at is null
      and transaction_reference is null
      and exists (
        select 1 from public.providers p
        where p.id = provider_payouts.provider_id and p.owner_user_id = auth.uid()
      )
    )
  );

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

  return jsonb_build_object(
    'providerId', p_provider_id,
    'grossEarnings', v_gross,
    'platformCommission', v_commission,
    'netEarnings', v_net,
    'paidOut', v_paid_out,
    'pendingPayout', v_pending_payout,
    'availableBalance', v_available,
    'commissionRate', 0.10,
    'currency', 'BDT'
  );
end;
$$;
