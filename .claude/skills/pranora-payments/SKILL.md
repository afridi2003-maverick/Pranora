---
name: pranora-payments
description: How money moves in Pranora - SSLCommerz online payment, cash, refunds, invoices, provider earnings and payouts. Use when touching checkout, payment status, prices at checkout, refunds, earnings or withdrawal requests.
---

# Payments

## Online payment, in order

1. `useOnlinePayment().pay()` posts a booking or order id and a method to `api/payments/session`. No amount is sent.
2. The route runs `init_online_payment` or `init_order_online_payment` as the buyer. The database sets the amount.
3. The buyer pays on the SSLCommerz page.
4. SSLCommerz calls `api/payments/ipn`, and the buyer returns through `api/payments/return`.
5. Both call `confirmPayment(val_id)` in `apps/web/lib/onlinePayments.ts`. It asks SSLCommerz again, then runs `verify_and_complete_payment` with the service role.
6. That RPC compares amount and currency with the payment row. A second call for the same payment changes nothing.

Only step 6 makes a payment `paid`. The return page shows what the database says.

## Other money

| What | Where |
|---|---|
| Cash at a clinic | `record_cash_payment` |
| Refund | `request_payment_refund`, `process_payment_refund`, `packages/api/src/payments/refunds.ts` |
| Invoice | `get_booking_invoice`, `packages/api/src/payments/invoices.ts` |
| Earnings | Recorded when a paid visit is completed or a paid order is delivered |
| Payout | `request_provider_payout`, `process_provider_payout`, `packages/api/src/payments/payouts.ts`, page `provider/payouts` |

These functions were fixed many times. Read the last definition (see `pranora-database`) before changing one.

## Settings

- `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`. Without them online payment is not offered, and cash still works.
- `SSLCOMMERZ_IS_SANDBOX`: sandbox unless it is exactly `false`.
- `NEXT_PUBLIC_APP_URL` builds the callback addresses.

## Common mistakes

- Marking something paid because the buyer came back with `result=success`.
- Sending a price, total, fee or discount from the browser and storing it.
- Adding money up with JavaScript decimals. Let SQL do it.
- Putting the store password in anything the browser receives.
- Returning an error to SSLCommerz for a payment that is already confirmed.

## Done

- [ ] Tested only with the sandbox or a stub, never a real payment
- [ ] A changed amount, a repeated callback and another person's order are all refused or harmless
- [ ] `supabase/tests/payments_*.sql` and `cash_payment.sql` cover the change
