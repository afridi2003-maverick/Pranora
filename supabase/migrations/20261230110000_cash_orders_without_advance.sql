-- ============================================================
-- A cash order without an advance goes to an admin
--
-- While online payment is off, a signed-in buyer orders with cash on delivery and no advance can be
-- paid. Such an order was cancelled after an hour and no admin heard about it. With online payment
-- on, the shop page starts the advance right after the order, so an order whose payment was never
-- started is one of these: its advance is dropped, and it waits for an admin like a paid order.
-- An order whose advance was started but not paid is still cancelled after an hour.
-- Needs 20261230100000_shop_order_admin_approval.sql.
-- ============================================================

create or replace function public.release_cash_orders()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  -- Two minutes leave the shop page time to start the advance
  update public.orders
  set advance_amount = 0, updated_at = now()
  where id in (
    select o.id from public.orders o
    where o.status = 'placed'
      and o.owner_id is not null
      and o.payment_method = 'cash'
      and o.payment_status = 'pending'
      and o.advance_amount > 0
      and o.advance_paid_at is null
      and o.created_at < now() - interval '2 minutes'
      and not exists (select 1 from public.payments p where p.order_id = o.id)
    for update of o skip locked
  );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.release_cash_orders() from public, anon, authenticated;

-- Dropping the advance also makes an order ready, so the admins are told then
drop trigger if exists trg_notify_order_progress on public.orders;
create trigger trg_notify_order_progress
  after insert or update of status, payment_status, advance_paid_at, advance_amount on public.orders
  for each row execute function public.notify_order_progress();

select cron.schedule('release-cash-orders', '* * * * *', $$select public.release_cash_orders()$$);
