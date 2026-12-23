-- ============================================================
-- Shops can move an order forward, not rewrite it
--
-- Shop owners could change the total, mark online orders paid, and cancel
-- without returning stock. Not SECURITY DEFINER, so that trusted functions
-- such as cancel_shop_order can be told apart from direct writes.
-- ============================================================

create or replace function public.guard_order_customer_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('anon', 'authenticated') or public.is_admin() then
    return new;
  end if;

  if (to_jsonb(new) - 'status' - 'payment_status' - 'updated_at')
     is distinct from (to_jsonb(old) - 'status' - 'payment_status' - 'updated_at') then
    raise exception 'Order details cannot be changed after checkout';
  end if;

  if new.status is distinct from old.status and (old.status, new.status) not in (
    ('placed', 'confirmed'), ('confirmed', 'shipped'), ('shipped', 'delivered'), ('delivered', 'returned')
  ) then
    raise exception 'Invalid order status change from % to %. Use cancel_shop_order to cancel.', old.status, new.status;
  end if;

  if new.payment_status is distinct from old.payment_status
     and not (new.payment_status = 'paid' and old.payment_status = 'pending' and old.payment_method = 'cash') then
    raise exception 'Only cash orders can be marked paid by the shop';
  end if;

  return new;
end;
$$;
