-- ============================================================
-- The platform keeps 5% (it was 10%): of what a shop sells online, and of every fee a clinic or
-- doctor earns, cash included. A shop's cash sales are its own business and are not counted.
-- Earnings already recorded keep the fee they were recorded with.
-- ============================================================

create or replace function public.platform_fee_rate()
returns numeric
language sql
immutable
set search_path = public
as $$ select 0.05 $$;

revoke all on function public.platform_fee_rate() from public, anon, authenticated;

/* The business a doctor is paid through. Without one there is no account to pay into. */
create or replace function public.vet_provider_id(p_vet_id uuid)
returns uuid
language sql
stable
set search_path = public
as $$
  select p.id
  from public.vets v
  join public.providers p on p.owner_user_id = v.user_id and p.type <> 'pet_shop'
  where v.id = p_vet_id
  order by (p.verification = 'verified') desc, p.created_at, p.id
  limit 1
$$;

revoke all on function public.vet_provider_id(uuid) from public, anon, authenticated;

create or replace function public.is_clinic(p_provider_id uuid)
returns boolean
language sql
stable
set search_path = public
as $$
  select exists (
    select 1 from public.providers
    where id = p_provider_id
      and type in ('vet_clinic', 'pet_hospital', 'govt_vet_hospital', 'freelance_vet')
  )
$$;

revoke all on function public.is_clinic(uuid) from public, anon, authenticated;

-- The clinic already holds a cash fee, so its line only takes the commission off: gross 0, net below 0.
-- It lowers what the clinic can withdraw, or leaves the clinic owing the platform.
alter table public.provider_earnings_ledger
  add column if not exists consultation_id uuid references public.online_consultations(id) on delete set null;
alter table public.provider_earnings_ledger
  drop constraint if exists provider_earnings_ledger_gross_amount_check,
  drop constraint if exists provider_earnings_ledger_net_amount_check;
alter table public.provider_earnings_ledger
  add constraint provider_earnings_ledger_gross_amount_check check (gross_amount >= 0),
  add constraint provider_earnings_ledger_net_amount_check check (net_amount = gross_amount - platform_fee);
create unique index if not exists provider_earnings_one_cash_per_booking
  on public.provider_earnings_ledger (booking_id) where payment_id is null and booking_id is not null;
create unique index if not exists provider_earnings_one_per_cash_consult
  on public.provider_earnings_ledger (consultation_id) where payment_id is null and consultation_id is not null;
create index if not exists provider_earnings_consultation_idx
  on public.provider_earnings_ledger (consultation_id) where consultation_id is not null;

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
  v_consult_id uuid;
  v_earned boolean;
  v_price numeric := 0;
  v_cash_fee numeric;
begin
  if tg_table_name = 'bookings' then
    v_booking_id := new.id;
    v_earned := new.status = 'completed' and new.payment_status = 'paid';
    v_price := coalesce(new.price, 0);
    select provider_id into v_provider_id from public.provider_locations where id = new.location_id;
  elsif tg_table_name = 'online_consultations' then
    v_consult_id := new.id;
    -- One the vet accepted without an online payment stays 'pending': the owner pays the vet directly
    v_earned := new.status = 'completed' and new.payment_status in ('paid', 'pending');
    v_price := new.fee_bdt;
    v_provider_id := public.vet_provider_id(new.vet_id);
  else
    v_order_id := new.id;
    v_earned := new.status = 'delivered' and new.payment_status = 'paid';
    v_provider_id := new.provider_id;
  end if;

  if v_earned and v_provider_id is not null then
    -- Only money that came through the gateway is owed to the provider
    insert into public.provider_earnings_ledger
      (provider_id, booking_id, consultation_id, payment_id, gross_amount, platform_fee, net_amount)
    select v_provider_id, v_booking_id, v_consult_id, p.id, p.amount, f.fee, p.amount - f.fee
    from public.payments p
    cross join lateral (select round(p.amount * public.platform_fee_rate(), 2) as fee) f
    where p.status = 'paid' and p.refund_status in ('none', 'rejected')
      and (p.booking_id = v_booking_id or p.order_id = v_order_id or p.consultation_id = v_consult_id)
    on conflict do nothing;

    if v_order_id is null and public.is_clinic(v_provider_id) then
      select round(greatest(0, v_price - coalesce(sum(p.amount), 0)) * public.platform_fee_rate(), 2)
      into v_cash_fee
      from public.payments p
      where p.status = 'paid' and p.refund_status in ('none', 'rejected')
        and (p.booking_id = v_booking_id or p.consultation_id = v_consult_id);
      if v_cash_fee > 0 then
        insert into public.provider_earnings_ledger
          (provider_id, booking_id, consultation_id, gross_amount, platform_fee, net_amount)
        values (v_provider_id, v_booking_id, v_consult_id, 0, v_cash_fee, -v_cash_fee)
        on conflict do nothing;
      end if;
    end if;
  elsif new.payment_status = 'refunded' then
    delete from public.provider_earnings_ledger l
    using public.payments p
    where l.payment_id = p.id and not l.is_settled
      and (p.booking_id = v_booking_id or p.order_id = v_order_id or p.consultation_id = v_consult_id);
    delete from public.provider_earnings_ledger l
    where l.payment_id is null and not l.is_settled
      and (l.booking_id = v_booking_id or l.consultation_id = v_consult_id);
  end if;
  return null;
end;
$$;

revoke execute on function public.record_provider_earning() from public, anon, authenticated;

drop trigger if exists trg_record_provider_earning on public.online_consultations;
create trigger trg_record_provider_earning
  after update of status, payment_status on public.online_consultations
  for each row execute function public.record_provider_earning();

-- The same as before, with the new rate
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
    'commissionRate', public.platform_fee_rate(),
    'currency', 'BDT'
  );
end;
$$;

-- ============================================================
-- What every shop and clinic sold, what the platform earned from it, and what is still owed
-- ============================================================

-- What counts: a shop's online money, and a clinic's whole fee. The list and the totals both read
-- this, so the lines always add up to the sum above them.
create or replace function public.platform_sales()
returns table (provider_id uuid, kind text, id uuid, happened_at timestamptz, amount numeric, online numeric, fee numeric)
language sql
stable
set search_path = public
as $$
  with paid as (
    select p.order_id, p.booking_id, p.consultation_id,
      sum(p.amount) as amount, coalesce(sum(l.platform_fee), 0) as fee
    from public.payments p
    left join public.provider_earnings_ledger l on l.payment_id = p.id
    where p.status = 'paid' and p.refund_status in ('none', 'rejected')
      and (p.order_id is not null or p.booking_id is not null or p.consultation_id is not null)
    group by p.order_id, p.booking_id, p.consultation_id
  ),
  work as (
    select o.provider_id, 'order' as kind, o.id, o.created_at as happened_at, o.total as price,
      p.amount as paid, p.fee as online_fee, null::numeric as cash_fee
    from public.orders o
    join paid p on p.order_id = o.id
    where o.status = 'delivered' and o.payment_status = 'paid'
    union all
    select l.provider_id, 'booking', b.id, coalesce(b.starts_at, b.created_at), coalesce(b.price, 0),
      p.amount, p.fee, c.platform_fee
    from public.bookings b
    join public.provider_locations l on l.id = b.location_id
    left join paid p on p.booking_id = b.id
    left join public.provider_earnings_ledger c on c.booking_id = b.id and c.payment_id is null
    where b.status = 'completed' and b.payment_status = 'paid'
    union all
    select public.vet_provider_id(v.vet_id), 'consultation', v.id, v.scheduled_at, v.fee_bdt,
      p.amount, p.fee, c.platform_fee
    from public.online_consultations v
    left join paid p on p.consultation_id = v.id
    left join public.provider_earnings_ledger c on c.consultation_id = v.id and c.payment_id is null
    where v.status = 'completed' and v.payment_status in ('paid', 'pending')
  ),
  counted as (
    select w.*, least(coalesce(w.paid, 0), w.price) as online,
      w.kind <> 'order' and public.is_clinic(w.provider_id) as is_clinic
    from work w
  )
  select c.provider_id, c.kind, c.id, c.happened_at,
    case when c.is_clinic then c.price else c.online end,
    c.online,
    coalesce(c.online_fee, 0) + coalesce(c.cash_fee, 0)
  from counted c
  where c.is_clinic or c.online > 0;
$$;

revoke all on function public.platform_sales() from public, anon, authenticated;

-- Clinic work finished in cash before today follows the same rule
insert into public.provider_earnings_ledger
  (provider_id, booking_id, consultation_id, gross_amount, platform_fee, net_amount)
select s.provider_id, case when s.kind = 'booking' then s.id end, case when s.kind = 'consultation' then s.id end,
  0, f.fee, -f.fee
from public.platform_sales() s
cross join lateral (select round((s.amount - s.online) * public.platform_fee_rate(), 2) as fee) f
where s.kind <> 'order' and f.fee > 0
on conflict do nothing;

create or replace function public.get_platform_accounts(
  p_kind text default 'all', -- 'all' | 'shop' | 'clinic'; groomers, trainers and the rest are only in 'all'
  p_limit integer default 20,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_superadmin() then
    raise exception 'only_superadmin' using errcode = '42501';
  end if;
  if p_kind is null or p_kind not in ('all', 'shop', 'clinic') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;

  return (
    with sold as (
      select provider_id, sum(amount) as amount, sum(online) as online
      from public.platform_sales() group by provider_id
    ),
    earned as (
      select provider_id, sum(platform_fee) as fee, sum(net_amount) as net
      from public.provider_earnings_ledger group by provider_id
    ),
    payouts as (
      select provider_id,
        coalesce(sum(net_amount) filter (where status = 'completed'), 0) as paid
      from public.provider_payouts group by provider_id
    ),
    accounts as (
      select p.id, p.name_bn, p.name_en, p.type,
        coalesce(s.amount, 0) as sold,
        coalesce(s.online, 0) as online,
        coalesce(s.amount, 0) - coalesce(s.online, 0) as cash,
        coalesce(e.fee, 0) as fee,
        coalesce(o.paid, 0) as paid_out,
        -- Not sent yet, asked for or not. Below zero, the clinic owes us the commission on its cash.
        coalesce(e.net, 0) - coalesce(o.paid, 0) as balance
      from public.providers p
      left join sold s on s.provider_id = p.id
      left join earned e on e.provider_id = p.id
      left join payouts o on o.provider_id = p.id
      where (p_kind = 'all'
          or (p_kind = 'shop' and p.type = 'pet_shop')
          or (p_kind = 'clinic' and public.is_clinic(p.id)))
        and (p.verification = 'verified' or s.provider_id is not null
          or e.provider_id is not null or o.provider_id is not null)
    )
    select jsonb_build_object(
      'total', count(*),
      'sold', coalesce(sum(sold), 0),
      'fee', coalesce(sum(fee), 0),
      'balance', coalesce(sum(greatest(balance, 0)), 0),
      'receivable', coalesce(sum(greatest(-balance, 0)), 0),
      'accounts', (
        select coalesce(jsonb_agg(to_jsonb(r) order by r.balance desc, r.sold desc, r.id), '[]'::jsonb)
        from (
          select * from accounts order by balance desc, sold desc, id
          limit least(greatest(coalesce(p_limit, 20), 1), 100)
          offset greatest(coalesce(p_offset, 0), 0)
        ) r
      )
    )
    from accounts
  );
end;
$$;

revoke all on function public.get_platform_accounts(text, integer, integer) from public, anon;
grant execute on function public.get_platform_accounts(text, integer, integer) to authenticated;

-- How one shop or clinic came to its total: the online orders, visits and consultations behind it.
-- No phone, address or medical text; the customer is only a name.
create or replace function public.get_platform_account_sales(
  p_provider_id uuid,
  p_limit integer default 10,
  p_offset integer default 0
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_superadmin() then
    raise exception 'only_superadmin' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'total', (select count(*) from public.platform_sales() s where s.provider_id = p_provider_id),
    'sales', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'id', s.id,
        'kind', s.kind,
        'code', coalesce(o.code, b.code),
        'customer', pr.full_name,
        'happened_at', s.happened_at,
        'service_bn', sv.name_bn,
        'service_en', sv.name_en,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'name_bn', g.name_bn, 'name_en', g.name_en, 'quantity', i.quantity, 'unit_price', i.unit_price
          ) order by g.name_en, i.id)
          from public.order_items i join public.products g on g.id = i.product_id
          where i.order_id = o.id
        ), '[]'::jsonb),
        'delivery_fee', o.delivery_fee,
        'order_total', o.total,
        'amount', s.amount,
        'online', s.online,
        'cash', s.amount - s.online,
        'fee', s.fee
      ) order by s.happened_at desc, s.id), '[]'::jsonb)
      from (
        select * from public.platform_sales() x where x.provider_id = p_provider_id
        order by x.happened_at desc, x.id
        limit least(greatest(coalesce(p_limit, 10), 1), 100)
        offset greatest(coalesce(p_offset, 0), 0)
      ) s
      left join public.orders o on s.kind = 'order' and o.id = s.id
      left join public.bookings b on s.kind = 'booking' and b.id = s.id
      left join public.online_consultations c on s.kind = 'consultation' and c.id = s.id
      left join public.provider_services ps on ps.id = b.provider_service_id
      left join public.services sv on sv.id = ps.service_id
      left join public.profiles pr on pr.id = coalesce(o.owner_id, b.owner_id, c.owner_user_id)
    )
  );
end;
$$;

revoke all on function public.get_platform_account_sales(uuid, integer, integer) from public, anon;
grant execute on function public.get_platform_account_sales(uuid, integer, integer) to authenticated;
