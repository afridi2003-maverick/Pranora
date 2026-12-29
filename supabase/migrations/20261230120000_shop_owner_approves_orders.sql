-- ============================================================
-- The shop approves its own orders
--
-- An admin approved every shop order. Now only the owner of the shop does, and the notice about an
-- order that is ready goes to them. A shop still cannot confirm an order by writing to the table:
-- the approval refuses an order whose advance is missing and records when it was given.
-- Orders that already wait are not announced again; the shop finds them in its list.
-- Needs 20261230110000_cash_orders_without_advance.sql.
-- ============================================================

-- 1. The approval ------------------------------------------------------------------------
create or replace function public.approve_shop_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Only the shop can approve its orders' using errcode = '42501';
  end if;

  select * into v_order from public.orders where id = p_order_id for update;
  if not found then
    raise exception 'order_not_found';
  end if;
  if not exists (
    select 1
    from public.providers p
    join public.profiles owner on owner.id = p.owner_user_id
    where p.id = v_order.provider_id
      and p.owner_user_id = auth.uid()
      and owner.account_status = 'active'
  ) then
    raise exception 'Only the shop can approve its orders' using errcode = '42501';
  end if;
  if v_order.status <> 'placed' then
    raise exception 'order_not_waiting';
  end if;

  -- trg_guard_order_advance refuses it while the advance is missing
  update public.orders
  set status = 'confirmed', approved_at = now(), updated_at = now()
  where id = v_order.id;

  return jsonb_build_object('success', true, 'order_id', v_order.id, 'order_code', v_order.code);
end;
$$;

revoke all on function public.approve_shop_order(uuid) from public, anon;
grant execute on function public.approve_shop_order(uuid) to authenticated;

-- 2. Who is told -------------------------------------------------------------------------
-- As in 20261230100000_shop_order_admin_approval.sql, for the shop instead of the admins.
-- The shop is not told about its own approval.
create or replace function public.notify_order_progress()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shop public.providers%rowtype;
  v_paid numeric := case
    when new.payment_status = 'paid' then new.total
    when new.advance_paid_at is not null then new.advance_amount
    else 0
  end;
begin
  select * into v_shop from public.providers where id = new.provider_id;

  if public.order_is_ready(new) and (tg_op = 'INSERT' or not public.order_is_ready(old)) then
    if v_shop.owner_user_id is not null then
      perform public.notify(v_shop.owner_user_id, 'order_to_approve', jsonb_build_object(
        'type', 'order_to_approve',
        'order_id', new.id,
        'order_code', new.code,
        'title_bn', 'নতুন অর্ডার আপনার অনুমোদনের অপেক্ষায় (' || new.code || ')',
        'title_en', 'New order for you to approve (' || new.code || ')',
        'body_bn', 'মোট ৳' || new.total || ', পাওয়া গেছে ৳' || v_paid || '।',
        'body_en', 'Total BDT ' || new.total || ', received BDT ' || v_paid || '.'
      ));
    end if;
    if new.owner_id is not null and v_paid > 0 then
      perform public.notify(new.owner_id, 'order_waiting', jsonb_build_object(
        'type', 'order_waiting',
        'order_id', new.id,
        'order_code', new.code,
        'title_bn', 'পেমেন্ট পাওয়া গেছে (' || new.code || ')',
        'title_en', 'Payment received (' || new.code || ')',
        'body_bn', '৳' || v_paid || ' পাওয়া গেছে। দোকান অনুমোদন দিলে রসিদ ইমেইলে যাবে।',
        'body_en', 'BDT ' || v_paid || ' is received. The receipt is emailed when the shop approves the order.'
      ));
    end if;
  elsif tg_op = 'UPDATE' and old.status = 'placed' and new.status = 'confirmed'
    and new.owner_id is not null then
    perform public.notify(new.owner_id, 'order_confirmed', jsonb_build_object(
      'type', 'order_confirmed',
      'order_id', new.id,
      'order_code', new.code,
      'title_bn', 'অর্ডার নিশ্চিত হয়েছে (' || new.code || ')',
      'title_en', 'Order confirmed (' || new.code || ')',
      'body_bn', 'পাওয়া গেছে ৳' || v_paid || '। বাকি ৳' || (new.total - v_paid) || ' ডেলিভারির সময় নগদ।',
      'body_en', 'Received BDT ' || v_paid || '. BDT ' || (new.total - v_paid) || ' is due in cash on delivery.'
    ));
  end if;
  return null;
exception when others then
  raise warning 'notify_order_progress failed: %', sqlstate;
  return null;
end;
$$;

revoke all on function public.notify_order_progress() from public, anon, authenticated;
