-- Forward-fix migration for BUG-07
-- Restrict customer updates on public.orders so customers cannot tamper with
-- total, subtotal, delivery_fee, payment_status, or mark orders delivered directly.

drop policy if exists "orders: customer cancel placed or shop update" on public.orders;
drop policy if exists "orders: shop or admin update" on public.orders;
drop policy if exists "orders: customer cancel placed" on public.orders;

create policy "orders: shop or admin update"
  on public.orders
  for update
  to authenticated
  using (
    public.is_admin() or
    exists (
      select 1 from public.providers p
      where p.id = orders.provider_id
      and p.owner_user_id = auth.uid()
    )
  )
  with check (
    public.is_admin() or
    exists (
      select 1 from public.providers p
      where p.id = orders.provider_id
      and p.owner_user_id = auth.uid()
    )
  );

-- Prevent direct customer UPDATE tampering of immutable pricing/payment columns
create or replace function public.guard_order_customer_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_shop_owner boolean := false;
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;

  select exists (
    select 1 from public.providers p
    where p.id = old.provider_id and p.owner_user_id = auth.uid()
  ) into v_is_shop_owner;

  if v_is_shop_owner then
    return new;
  end if;

  -- Non-owner/non-admin callers may only cancel placed/confirmed orders via RPC
  if new.owner_id is distinct from old.owner_id
     or new.provider_id is distinct from old.provider_id
     or new.subtotal is distinct from old.subtotal
     or new.delivery_fee is distinct from old.delivery_fee
     or new.total is distinct from old.total
     or new.payment_status is distinct from old.payment_status
     or (new.status is distinct from old.status and new.status <> 'cancelled') then
    raise exception 'Unauthorized order update: customers may only cancel via cancel_shop_order';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_order_customer_update on public.orders;
create trigger trg_guard_order_customer_update
  before update on public.orders
  for each row execute function public.guard_order_customer_update();
