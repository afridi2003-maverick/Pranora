-- ============================================================
-- Payments, orders and bookings are written by RPCs only
--
-- Customers could insert or edit these rows directly and choose their own
-- price, total and payment status. create_booking, create_shop_order,
-- init_online_payment and verify_and_complete_payment set those on the server.
-- ============================================================

drop policy if exists "payments: user can insert own payment" on public.payments;
drop policy if exists "orders: customer insert own" on public.orders;
drop policy if exists "order_items: insert via order" on public.order_items;

drop policy if exists "bookings: insert own or admin" on public.bookings;
create policy "bookings: admin insert"
  on public.bookings for insert
  with check (public.is_admin());

drop policy if exists "bookings: update own, provider, or admin" on public.bookings;
create policy "bookings: admin update"
  on public.bookings for update
  using (public.is_admin())
  with check (public.is_admin());
