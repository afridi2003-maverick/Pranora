-- ============================================================================
-- Security fix: customers could insert orders with arbitrary total/paid (FIND-08)
-- ----------------------------------------------------------------------------
-- The "orders: customer insert own" policy only checked auth.uid() = owner_id,
-- so a customer could INSERT an order directly with any subtotal/total and
-- payment_status='paid', bypassing create_shop_order (which validates items,
-- stock, pricing and delivery fee). Block direct client inserts; all order
-- creation must go through create_shop_order, which runs as a SECURITY DEFINER
-- (current_user = postgres at insert time) and is therefore allowed.
-- Forward-only.
-- ============================================================================

create or replace function public.guard_orders_direct_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Allow the SECURITY DEFINER path (create_shop_order), superuser/test and admin.
  if current_user in ('postgres', 'supabase_admin') or public.is_admin() then
    return new;
  end if;
  raise exception 'Orders must be created via create_shop_order()';
end;
$$;

drop trigger if exists trg_guard_orders_direct_insert on public.orders;
create trigger trg_guard_orders_direct_insert
  before insert on public.orders
  for each row execute function public.guard_orders_direct_insert();
