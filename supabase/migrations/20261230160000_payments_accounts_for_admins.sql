-- Admins read the accounts of shops and clinics too: they send the payouts.
-- Only the check at the top changed; the rights to call these functions stay as they are.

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
  if auth.uid() is null or not public.is_admin() then
    raise exception 'only_admin' using errcode = '42501';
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
  if auth.uid() is null or not public.is_admin() then
    raise exception 'only_admin' using errcode = '42501';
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
