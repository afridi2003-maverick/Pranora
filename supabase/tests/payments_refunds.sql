-- supabase/tests/payments_refunds.sql
-- Task: PAY-3 — Invoices & refunds
-- Owner: Afridi | Sprint: S8

begin;
select plan(10);

-- 1 customer, 2 clinic owner, 3 stranger, 4 admin. Their profiles come from the trigger on auth.users
insert into auth.users (id, email)
  select ('11111111-0003-0000-0000-00000000000' || n)::uuid, 'pay-0003-' || n || '@pranora.test' from generate_series(1, 4) n;
insert into public.user_roles (user_id, role, status) values ('11111111-0003-0000-0000-000000000004', 'admin', 'verified');
insert into public.providers (id, owner_user_id, type, name_en, phone, verification) values
  ('22222222-0003-0000-0000-000000000001', '11111111-0003-0000-0000-000000000002', 'vet_clinic', 'Payment Test Clinic', '+8801700000092', 'verified');
insert into public.provider_locations (id, provider_id, name_en, location) values
  ('66666666-0003-0000-0000-000000000001', '22222222-0003-0000-0000-000000000001', 'Branch', st_setsrid(st_makepoint(90.4, 23.8), 4326));
insert into public.provider_services (id, location_id, service_id, price) values
  ('33333333-0003-0000-0000-000000000001', '66666666-0003-0000-0000-000000000001', (select id from public.services where slug = 'clinic_visit'), 500);
insert into public.bookings (id, code, owner_id, location_id, provider_service_id, type, status, price, payment_method, payment_status) values
  ('44444444-0003-0000-0000-000000000001', 'PRN-PAY301', '11111111-0003-0000-0000-000000000001', '66666666-0003-0000-0000-000000000001',
   '33333333-0003-0000-0000-000000000001', 'slot', 'confirmed', 500, 'bkash', 'paid');
insert into public.payments (id, booking_id, user_id, amount, currency, method, status, gateway, gateway_tran_id) values
  ('55555555-0003-0000-0000-000000000001', '44444444-0003-0000-0000-000000000001', '11111111-0003-0000-0000-000000000001',
   500, 'BDT', 'bkash', 'paid', 'sslcommerz', 'PRN-PAY3-TXN-001');

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', p_user, true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;

-- ---------- A stranger ----------
select pg_temp.act_as('11111111-0003-0000-0000-000000000003');
select throws_ok(
  $$ select public.request_payment_refund('55555555-0003-0000-0000-000000000001', 'Malicious refund attempt') $$,
  'Unauthorized: Payment does not belong to caller', 'non-owner cannot request refund');
select throws_like(
  $$ select public.get_booking_invoice('44444444-0003-0000-0000-000000000001') $$,
  'Unauthorized%', 'a stranger cannot read the invoice');

-- ---------- The customer ----------
select pg_temp.act_as('11111111-0003-0000-0000-000000000001');
select throws_like(
  $$ select public.request_payment_refund('55555555-0003-0000-0000-000000000001', 'Too much', 501) $$,
  'Invalid refund amount%', 'a refund cannot be more than was paid');
select lives_ok(
  $$ select public.request_payment_refund('55555555-0003-0000-0000-000000000001', 'Vet was unavailable at scheduled time') $$,
  'request_payment_refund executes successfully for payment owner');
select is(
  (select refund_status from public.payments where id = '55555555-0003-0000-0000-000000000001'),
  'requested', 'refund_status is updated to requested');
select throws_ok(
  $$ select public.request_payment_refund('55555555-0003-0000-0000-000000000001', 'Duplicate request attempt') $$,
  'A refund has already been requested or processed for this payment', 'duplicate refund request is rejected');
select throws_ok(
  $$ select public.process_payment_refund('55555555-0003-0000-0000-000000000001', 'approved', 'Should fail') $$,
  'Unauthorized: Only administrators can process refunds', 'the customer cannot approve their own refund');
select is(
  (select (public.get_booking_invoice('44444444-0003-0000-0000-000000000001')->>'total')::numeric),
  500.00, 'the customer''s invoice shows what was paid');

-- ---------- An admin ----------
select pg_temp.act_as('11111111-0003-0000-0000-000000000004');
select lives_ok(
  $$ select public.process_payment_refund('55555555-0003-0000-0000-000000000001', 'approved', 'Refund processed to bKash') $$,
  'admin successfully processes refund');
reset role;
select results_eq(
  $$ select p.status::text, p.refund_status, b.payment_status::text, b.status::text
     from public.payments p join public.bookings b on b.id = p.booking_id where p.id = '55555555-0003-0000-0000-000000000001' $$,
  $$ values ('refunded', 'processed', 'refunded', 'cancelled_by_provider') $$,
  'the payment and its booking are refunded');

select * from finish();
rollback;
