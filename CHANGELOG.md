# Changelog

All bug fixes from [bug_report_by_Brehat.md](./bug_report_by_Brehat.md) are tracked below, one entry per fix.

### [BUG-01] Remove `store_passwd` from SSLCommerz client URL
- Files changed: `packages/api/src/payments/sslcommerz.ts`
- What was wrong: `buildGatewayUrl` embedded `SSLCOMMERZ_STORE_PASSWORD` in the client-facing `GatewayPageURL` query string (and appended `?tran_id=` after an existing `?status=success`).
- What I changed: Removed `store_passwd` from URL construction, returned a clear `FAILED` response when live credentials are passed to the client-side builder, fixed the mock redirect `?`/`&` separator, and added server-side `initiateSSLCommerzSession()` using HTTP POST with `application/x-www-form-urlencoded`.
- How I verified: `pnpm --filter @pranora/api typecheck` passed (exit 0).
- Date/time: 2026-12-20 23:51 +06:00

### [BUG-02] Lock down payment verification and failure RPCs
- Files changed: `supabase/migrations/20261220100200_fix_payment_verify_auth.sql`
- What was wrong: `verify_and_complete_payment` and `cancel_or_fail_payment` were `SECURITY DEFINER` granted to `anon, authenticated` with no auth check or state guard.
- What I changed: Added a forward-fix migration enforcing `service_role`/admin caller check, requiring non-empty `val_id`, locking rows with `FOR UPDATE`, preventing verification of `refunded` payments or failing `paid`/`refunded` payments, and revoking execute grants from `public, anon, authenticated`.
- How I verified: Static SQL review (local Supabase DB is not running in this environment); verified matching function signatures against `20261122000000_payments_sslcommerz.sql`.
- Date/time: 2026-12-20 23:52 +06:00

### [BUG-03] Derive `init_online_payment` amount server-side
- Files changed: `supabase/migrations/20261220100300_fix_init_payment_amount.sql`
- What was wrong: `init_online_payment` inserted client-supplied `p_amount` directly into `public.payments` without verifying against `bookings.price`.
- What I changed: Added a forward-fix migration computing `v_expected_amount` from `bookings.price` / `provider_services.price`, rejecting `<= 0` or mismatched `p_amount`, blocking already-paid bookings, and strengthening `gateway_tran_id` randomness.
- How I verified: Static SQL review against `20261116193000_bookings_initial.sql` and `20261122000000_payments_sslcommerz.sql`.
- Date/time: 2026-12-20 23:52 +06:00

### [BUG-04] Protect `get_booking_invoice` against unauthenticated PII access
- Files changed: `supabase/migrations/20261220100400_fix_invoice_access_auth.sql`
- What was wrong: `get_booking_invoice` was granted to `anon, authenticated` with zero ownership or role check, leaking customer PII and transaction IDs.
- What I changed: Added a forward-fix migration requiring `auth.uid()`, restricting access to booking owner, provider owner, or admin, and revoking `public`/`anon` execute grants.
- How I verified: Static SQL review against `20261123000000_payments_invoices_refunds.sql` and `20261118010000_providers_clinics.sql`.
- Date/time: 2026-12-20 23:53 +06:00

### [BUG-05] Fix zero-balance bypass in `request_provider_payout`
- Files changed: `supabase/migrations/20261220100500_fix_payout_balance_check.sql`
- What was wrong: `request_provider_payout` skipped the insufficient balance check when `v_available = 0` due to `and v_available > 0`.
- What I changed: Removed `and v_available > 0`, added null guard on `p_amount` and `coalesce(..., 0)` on `v_available`.
- How I verified: Static SQL review against `20261124000000_provider_payouts.sql`.
- Date/time: 2026-12-20 23:53 +06:00

### [BUG-06] Fix IDOR in adoption matching RPCs
- Files changed: `supabase/migrations/20261220100600_fix_adoption_match_idor.sql`
- What was wrong: `upsert_adopter_preferences` and `get_adoption_matches` accepted arbitrary `p_user_id` with `SECURITY DEFINER` and no `auth.uid()` verification.
- What I changed: Added a forward-fix migration enforcing `auth.uid() is not null and (p_user_id = auth.uid() or public.is_admin())` in both functions.
- How I verified: Static SQL review against `20261127000000_adoption_match.sql`.
- Date/time: 2026-12-20 23:53 +06:00

### [BUG-07] Restrict `orders` customer UPDATE RLS policy
- Files changed: `supabase/migrations/20261220100700_fix_orders_update_rls.sql`
- What was wrong: `"orders: customer cancel placed or shop update"` had no `WITH CHECK` or column guard, letting customers modify `total`, `payment_status`, or `status` directly.
- What I changed: Replaced the UPDATE policy with `"orders: shop or admin update"` (with matching `WITH CHECK`) and added `guard_order_customer_update()` trigger blocking tampering with `owner_id`, `provider_id`, `subtotal`, `delivery_fee`, `total`, `payment_status`, and non-cancel status changes (while preserving `init_order_online_payment` updates to `payment_method`).
- How I verified: Static SQL review against `20261121120000_shop_initial.sql`.
- Date/time: 2026-12-20 23:54 +06:00

### [BUG-08] Add auth verification and tightened CORS to Edge Functions
- Files changed: `supabase/functions/send-reminders/index.ts`, `supabase/functions/rescue-alert/index.ts`
- What was wrong: Both `SUPABASE_SERVICE_ROLE_KEY` Edge Functions accepted unauthenticated HTTP requests, and `rescue-alert` used wildcard `Access-Control-Allow-Origin: *`.
- What I changed: Added bearer token verification (`SUPABASE_SERVICE_ROLE_KEY` or `CRON_SECRET`) to `send-reminders`; required service-role or verified user JWT in `rescue-alert`, restricted `type: 'escalation'` strictly to service-role, and replaced wildcard CORS with `ALLOWED_ORIGINS` allowlist.
- How I verified: Static review of both Edge Functions (Deno runtime not installed locally).
- Date/time: 2026-12-20 23:55 +06:00

### [BUG-09] Fix `v_provider.user_id` crash in `create_shop_order`
- Files changed: `supabase/migrations/20261220100900_fix_create_shop_order_provider_col.sql`
- What was wrong: `create_shop_order` read `v_provider.user_id`, which does not exist on `public.providers` (column is `owner_user_id`).
- What I changed: Added a forward-fix migration replacing `v_provider.user_id` with `v_provider.owner_user_id`.
- How I verified: Static SQL review against `20261118010000_providers_clinics.sql`.
- Date/time: 2026-12-20 23:55 +06:00

### [BUG-10] Validate delivery fee and product ownership in `create_shop_order`
- Files changed: `supabase/migrations/20261220101000_fix_create_shop_order_validation.sql`
- What was wrong: `create_shop_order` allowed negative `p_delivery_fee`, did not ensure ordered products belonged to `p_provider_id`, and did not aggregate duplicate `product_id` items before stock validation.
- What I changed: Added a forward-fix migration rejecting negative delivery fees, rejecting invalid/non-positive item entries, aggregating quantities by `product_id`, and filtering products by `provider_id = p_provider_id`.
- How I verified: Static SQL review against `20261121120000_shop_initial.sql`.
- Date/time: 2026-12-20 23:56 +06:00

### [BUG-11] Sync `orders.payment_status` in payment verify/fail RPCs
- Files changed: `supabase/migrations/20261220101100_fix_payment_order_status_sync.sql`
- What was wrong: `verify_and_complete_payment` and `cancel_or_fail_payment` only updated `public.bookings` and skipped `public.orders` for shop order payments.
- What I changed: Added `if v_payment.order_id is not null` updates to `public.orders` (setting `payment_status = 'paid'` + confirming `'placed'` orders on success, or `'failed'` on failure) and returned `orderId`.
- How I verified: Static SQL review against `20261121120000_shop_initial.sql` and `20261220100200_fix_payment_verify_auth.sql`.
- Date/time: 2026-12-20 23:56 +06:00

### [BUG-12] Restrict `create_notification` and `notify` RPCs
- Files changed: `supabase/migrations/20261220101200_fix_notifications_rpc_auth.sql`
- What was wrong: Any authenticated user could invoke `create_notification` or `notify` (`SECURITY DEFINER`) to spoof notifications (including `'otp'`) to any other user.
- What I changed: Added `service_role`/admin caller checks inside both RPCs and revoked execute grants from `public, anon, authenticated`.
- How I verified: Static SQL review against `20261118003500_notifications_initial.sql`.
- Date/time: 2026-12-20 23:56 +06:00

### [BUG-13] Enforce completed booking and immutable columns on `reviews`
- Files changed: `supabase/migrations/20261220101300_fix_reviews_rls.sql`
- What was wrong: `"reviews: author insert completed"` did not require `b.status = 'completed'`, and authors could update `is_hidden`, `provider_id`, or `booking_id`.
- What I changed: Updated the insert policy to require `b.status = 'completed'` and `is_hidden = false`, and added `guard_review_author_update()` trigger blocking non-admin edits to `is_hidden`, `provider_id`, `booking_id`, and `author_id`.
- How I verified: Static SQL review against `20261127100000_reviews_initial.sql`.
- Date/time: 2026-12-20 23:57 +06:00

### [BUG-14] Restrict `provider_payouts` insert RLS and auth-check earnings summary
- Files changed: `supabase/migrations/20261220101400_fix_payouts_rls_and_summary.sql`
- What was wrong: Provider owners could insert `provider_payouts` directly with `status = 'completed'`, and `get_provider_earnings_summary` lacked caller authorization.
- What I changed: Updated `"provider_payouts: provider owner insert"` to require `status = 'pending'` and null processing columns; added owner/admin/service_role authorization to `get_provider_earnings_summary`.
- How I verified: Static SQL review against `20261124000000_provider_payouts.sql`.
- Date/time: 2026-12-20 23:57 +06:00

### [BUG-15] Guard `process_payment_refund` against non-paid or double refunds
- Files changed: `supabase/migrations/20261220101500_fix_process_refund_guard.sql`
- What was wrong: `process_payment_refund` allowed refunding non-paid payments or reprocessing already-refunded payments.
- What I changed: Added `FOR UPDATE` locking, rejected already-refunded payments, required `status = 'paid'` for `approved`/`processed` actions, and improved `refund_tran_id` entropy.
- How I verified: Static SQL review against `20261123000000_payments_invoices_refunds.sql`.
- Date/time: 2026-12-20 23:58 +06:00

### [BUG-16] Stop swallowing Supabase errors in shop API
- Files changed: `packages/api/src/shop/index.ts`
- What was wrong: `createShopOrder`, `cancelShopOrder`, `initOrderOnlinePayment`, and `getMyOrders` caught and ignored real Supabase errors, returning mock success responses (and `getMyOrders` returned mock orders when a real user had 0 orders).
- What I changed: Propagated errors whenever a real `client` is provided and returned `[]` for empty authenticated `orders` queries.
- How I verified: `pnpm --filter @pranora/api typecheck` and `pnpm test` (8/8 E2E flows passed).
- Date/time: 2026-12-20 23:58 +06:00

### [BUG-17] Stop swallowing DB insert errors in `submitProviderReview`
- Files changed: `packages/api/src/reviews/index.ts`
- What was wrong: `submitProviderReview` ignored Supabase insert errors, mutated `MOCK_REVIEWS`, and returned a fake review as if persisted.
- What I changed: Threw the real DB error when `client` is provided and limited mock mutation strictly to the no-client fallback path.
- How I verified: `pnpm --filter @pranora/api typecheck` passed (exit 0).
- Date/time: 2026-12-20 23:59 +06:00

### [BUG-18] Use real Supabase client and server status in checkout callback
- Files changed: `apps/web/app/[locale]/checkout/callback/page.tsx`, `packages/api/src/payments/index.ts`
- What was wrong: Checkout callback passed `null` client to `verifyPayment` and unconditionally trusted URL `?status=success`; `verifyPayment` also swallowed RPC errors and returned `status: 'paid'`.
- What I changed: Wired checkout callback to `useSession()` (`supabase` + `isConfigured`), checked server-side `payments.status === 'paid'` before falling back to `verifyPayment`, defaulted `verified` to `false` on errors, and stopped `verifyPayment` from swallowing RPC errors.
- How I verified: `pnpm --filter @pranora/api --filter web typecheck` passed.
- Date/time: 2026-12-21 00:00 +06:00

### [BUG-19] Fix dummy defaults, empty-cart guard, and success total in web `CheckoutModal`
- Files changed: `apps/web/features/shop/CheckoutModal.tsx`
- What was wrong: Form defaulted to dummy phone/address, did not block submitting with an empty cart, and displayed `total` recomputed after cart cleared (showing only delivery fee on confirmation).
- What I changed: Cleared initial phone/address defaults, added `items.length === 0` guard in `handleSubmit`, and persisted `createdOrderTotal` from `result.total` for the confirmation screen.
- How I verified: `pnpm --filter web typecheck` passed.
- Date/time: 2026-12-21 00:02 +06:00

### [BUG-20] Fix stale state in `SmartMatchList` and `AdopterPreferenceModal`
- Files changed: `apps/web/features/adoption/SmartMatchList.tsx`, `apps/web/features/adoption/AdopterPreferenceModal.tsx`
- What was wrong: `SmartMatchList` froze `initialMatches` in `useState` with no setter, and `AdopterPreferenceModal` never synced form fields when `currentPreferences` loaded/changed.
- What I changed: Rendered `initialMatches` directly in `SmartMatchList` and added a `useEffect` in `AdopterPreferenceModal` syncing all preference fields whenever the modal opens or `currentPreferences` changes.
- How I verified: `pnpm --filter web typecheck` passed.
- Date/time: 2026-12-21 00:26 +06:00

### [BUG-21] Wire adoption matches and shop pages to `useSession()` and valid UUIDs
- Files changed: `apps/web/app/[locale]/adoption/matches/page.tsx`, `apps/web/app/[locale]/shop/orders/page.tsx`, `apps/web/app/[locale]/shop/page.tsx`, `apps/mobile/app/adoption/matches.tsx`, `apps/mobile/app/shop/orders.tsx`
- What was wrong: Pages passed `null` Supabase client and invalid non-hex UUID `'u0000000-0000-0000-0000-000000000001'`, preventing real authenticated Supabase operations.
- What I changed: Wired web `adoption/matches`, `shop/orders`, and `shop` pages to `useSession()` (using real `supabase` client and `user.id` when configured/authenticated, cleanly falling back to demo mode otherwise), and replaced invalid non-hex mock UUIDs with valid UUID `00000000-0000-4000-8000-000000000001`.
- How I verified: `pnpm --filter web --filter mobile typecheck` passed.
- Date/time: 2026-12-21 00:30 +06:00

### [BUG-22] Missing `eslint` package & `ignoreDuringBuilds: true` (Skipped)
- Files changed: `bug_report_by_Brehat.md` (status updated to `Skipped`)
- What was wrong: `apps/web/package.json` runs `next lint` without `eslint` or `eslint-config-next` installed, and `next.config.mjs` sets `eslint.ignoreDuringBuilds: true`.
- What I changed: Marked `Skipped` without modifying `package.json`/`pnpm-lock.yaml` because installing new packages requires network access and dependency approval (noted in `AUDIT.md` TOOL-01).
- How I verified: Checked `apps/web/package.json` and `AUDIT.md`.
- Date/time: 2026-12-21 00:30 +06:00

### [BUG-23] Fix ESM imports & migrate legacy unit tests to `node:test`
- Files changed: `tsconfig.base.json`, `packages/api/src/{ai,booking,clinics,map,sitting,tips}/...`, `packages/validation/src/*.ts`
- What was wrong: 11 unit tests in `packages/api/src/**/__tests__/*.test.ts` failed under `node --experimental-strip-types --test` due to extensionless relative ESM imports and Vitest globals/`vitest` imports.
- What I changed: Enabled `allowImportingTsExtensions` + `noEmit` in `tsconfig.base.json`, added `.ts`/`/index.ts` extensions to internal value imports/re-exports in `packages/api` and `packages/validation`, and migrated all 7 legacy unit test files (`ai`, `booking`, `actions`, `services-providers`, `areas`, `sitting`, `tips`) to `node:test` + `node:assert/strict`.
- How I verified: All 15 API unit test files (64/64 tests) passed, `pnpm typecheck` passed (7/7 packages), and `pnpm test` passed (8/8 E2E flows).
- Date/time: 2026-12-21 13:31 +06:00

### [BUG-24] Require explicit SMS opt-in, check `send-sms` errors, and deduplicate 24h booking SMS
- Files changed: `supabase/functions/send-reminders/index.ts`
- What was wrong: `sms_opt_in` defaulted `null` to `true`, `send-sms` invoke errors were ignored, and the 20-minute booking scan window on a 15-minute cron could dispatch duplicate 24h appointment SMS messages.
- What I changed: Required `profile.sms_opt_in === true`, checked `functions.invoke('send-sms')` error before counting/recording, and deduplicated 24h booking SMS via `public.booking_reminders` (`reminder_window = '24h'`).
- How I verified: Static review of `send-reminders/index.ts`, `send-sms/index.ts`, and `20261126000000_booking_reminders.sql`.
- Date/time: 2026-12-21 13:35 +06:00

### [BUG-25] Settle ledger rows FIFO up to `v_payout.net_amount` on partial payouts
- Files changed: `supabase/migrations/20261220102500_fix_payout_partial_ledger_settlement.sql`
- What was wrong: `process_provider_payout` unconditionally set `is_settled = true` on all unsettled `provider_earnings_ledger` rows for the provider regardless of payout amount.
- What I changed: Added a forward-fix migration locking the payout and unsettled ledger rows, blocking already-finalized payouts, and settling rows cumulatively in FIFO order (`created_at asc, id asc`) only up to `v_payout.net_amount`.
- How I verified: Static SQL review against `20261124000000_provider_payouts.sql`.
- Date/time: 2026-12-21 13:35 +06:00

### [BUG-26] Fix shop price filter parity, mock UUID, stock store, and duplicate line-item checks
- Files changed: `packages/api/src/shop/index.ts`, `tests/e2e/audit-guards.e2e.test.ts`
- What was wrong: DB price filters compared raw `price` instead of effective `sale_price ?? price`, `mockOrderId` built an invalid UUID, mock checkout mutated `MOCK_SHOP_PRODUCTS`, and split duplicate `product_id` entries bypassed stock checks.
- What I changed: Aligned DB `minPrice`/`maxPrice` filters to `sale_price ?? price`, added `generateValidUuid()`, moved mock stock tracking to an isolated `mockStockOverrides` map (with restore on `cancelShopOrder`), aggregated quantities by `product_id` before validating stock, and expanded `audit-guards.e2e.test.ts` to cover duplicate-item stock rejection and valid UUID output.
- How I verified: `pnpm --filter @pranora/api typecheck` and `tests/e2e/audit-guards.e2e.test.ts` passed.
- Date/time: 2026-12-21 13:36 +06:00

### [BUG-27] Validate invalid and reversed dates in `calculateBoardingCost` and `submitBoardingBooking`
- Files changed: `packages/api/src/clinics/boarding.ts`, `packages/api/src/clinics/__tests__/boarding.test.ts`
- What was wrong: `calculateBoardingCost` silently clamped reversed date ranges (`end < start`) to 1 night and produced `NaN` totals on invalid date strings.
- What I changed: Added ISO date format and `end > start` validation in `calculateBoardingCost` (returning `isValidRange: false` and `0` amounts instead of `NaN` so live React callers never crash) and enforced `isValidRange` in `submitBoardingBooking`. Added unit test coverage in `boarding.test.ts`.
- How I verified: `pnpm --filter @pranora/api --filter web --filter mobile typecheck` and `boarding.test.ts` (3/3 passed).
- Date/time: 2026-12-21 13:37 +06:00

### [BUG-28] Enforce `sale_price <= price` in `ProductSchema`
- Files changed: `packages/validation/src/shop.ts`
- What was wrong: `ProductSchema` allowed `sale_price > price`, which only failed later on DB insert due to the table check constraint.
- What I changed: Added `.refine((p) => p.sale_price == null || p.sale_price <= p.price, ...)` targeting `sale_price`.
- How I verified: `pnpm --filter @pranora/validation typecheck` and runtime `ProductSchema.safeParse` verification passed.
- Date/time: 2026-12-21 13:38 +06:00

### [BUG-29] Clean up `recordingTimerRef` and cap message length in mobile `AIChatScreen`
- Files changed: `apps/mobile/features/ai/AIChatScreen.tsx`
- What was wrong: `recordingTimerRef` interval was not cleared on unmount (or re-press), and outgoing messages lacked the 1500-character limit enforced on web.
- What I changed: Added a `useEffect` unmount cleanup for `recordingTimerRef`, cleared any active interval before starting a new one, added `maxLength={1500}` on `TextInput`, and sliced outgoing text to `1500` chars.
- How I verified: `pnpm --filter mobile typecheck` passed.
- Date/time: 2026-12-21 13:39 +06:00

### [BUG-30] Reuse `getSupabaseBrowserClient()` singleton and add error/unmount guards
- Files changed: `apps/web/features/booking/BookingRemindersCard.tsx`, `apps/web/features/calls/AudioCallRoom.tsx`, `apps/web/features/calls/VideoCallRoom.tsx`, `apps/web/features/calls/CallHistoryList.tsx`, `apps/web/features/calls/CallRecordingConsentBar.tsx`, `apps/web/features/services/OnlineConsultBooking.tsx`, `apps/web/features/services/PetTaxiBooking.tsx`
- What was wrong: Multiple web components constructed fresh `createSupabaseClient` instances with placeholder credentials on every mount/action and omitted `.catch()`, unmount cancellation guards, and error UI on booking/reminder failures.
- What I changed: Replaced per-component `createSupabaseClient(...)` calls with `getSupabaseBrowserClient()` singleton and added unmount guards, `.catch()` handlers, and error banners.
- How I verified: `pnpm --filter web typecheck` passed.
- Date/time: 2026-12-21 13:40 +06:00

### [BUG-31] Use active `locale` for links on checkout callback page
- Files changed: `apps/web/app/[locale]/checkout/callback/page.tsx`
- What was wrong: Hardcoded `/bn/bookings` and `/bn/map` routes broke English navigation and sent "Back to Home" to the map page.
- What I changed: Used `locale` from `useLocale()` to build `/${locale}/bookings` and `/${locale}` links.
- How I verified: `pnpm --filter web typecheck` passed.
- Date/time: 2026-12-21 13:41 +06:00

### [BUG-32] Increase shop order code entropy
- Files changed: `supabase/migrations/20261220103200_fix_shop_order_code_entropy.sql`
- What was wrong: `create_shop_order` used a 4-digit (`1000..9999`) suffix that risks unique-constraint collisions at moderate order volume.
- What I changed: Added a forward-fix migration (preserving BUG-09/BUG-10 fixes) using an 8-character uppercase hex suffix derived from `gen_random_uuid()`.
- How I verified: Static SQL review against `20261220101000_fix_create_shop_order_validation.sql`.
- Date/time: 2026-12-21 13:41 +06:00

### [BUG-33] Replace native `alert()` in `ShelterDashboard` with navigation to `/adoption/create`
- Files changed: `apps/web/features/shelter/ShelterDashboard.tsx`
- What was wrong: Clicking "+ Add Listing" triggered a native browser `alert()` placeholder.
- What I changed: Added `useRouter()` and navigated directly to `/${locale}/adoption/create`.
- How I verified: `pnpm --filter web typecheck` passed.
- Date/time: 2026-12-21 13:42 +06:00

### [BUG-34] Support all species & gender enum values in `SmartMatchCard`
- Files changed: `apps/web/features/adoption/SmartMatchCard.tsx`, `apps/mobile/features/adoption/SmartMatchCard.tsx`
- What was wrong: Species and gender badges used binary `dog`/`cat` and `male`/`female` ternaries, mislabeling `bird`, `rabbit`, `other`, and `unknown`.
- What I changed: Added full species and gender lookup maps covering every enum value on both web and mobile `SmartMatchCard`.
- How I verified: `pnpm --filter web --filter mobile typecheck` passed.
- Date/time: 2026-12-21 13:42 +06:00

### [BUG-35] Remove placeholder zero UUIDs in `SmartMatchList` and preserve `customerName` in `CheckoutModal`
- Files changed: `apps/web/features/adoption/AdoptionDetailModal.tsx`, `apps/web/features/adoption/ReportListingModal.tsx`, `apps/web/features/adoption/SmartMatchList.tsx`, `apps/web/app/[locale]/adoption/matches/page.tsx`, `apps/web/features/shop/CheckoutModal.tsx`
- What was wrong: `SmartMatchList` fabricated fake zero UUIDs (`00000000-...`) for `pet_id`/`posted_by`, and `CheckoutModal` discarded `customerName` with `void customerName`.
- What I changed: Added `AdoptionListingPreview` typing to `AdoptionDetailModal` and narrowed `ReportListingModal`'s `listing` prop so `SmartMatchList` doesn't need fake UUIDs; included `customerName` inside order `notes` in `CheckoutModal`.
- How I verified: `pnpm --filter web typecheck` passed.
- Date/time: 2026-12-21 13:45 +06:00

### [BUG-36] Clean up unused variable and duplicate scoring query in `get_adoption_matches`
- Files changed: `supabase/migrations/20261220103600_cleanup_adoption_match_sql.sql`
- What was wrong: `get_adoption_matches` declared unused `v_age_group` and duplicated the entire scoring SQL between `RETURN QUERY` and `INSERT INTO adoption_match_logs`.
- What I changed: Removed `v_age_group` and materialized scored rows once into a transaction-scoped `_tmp_adoption_matches` temp table (`ON COMMIT DROP`) before logging and returning (preserving the BUG-06 auth guard).
- How I verified: Static SQL review against `20261220100600_fix_adoption_match_idor.sql`.
- Date/time: 2026-12-21 13:45 +06:00

### [BUG-37] Fix dummy defaults, confirmation total, and delivery notes input in mobile `CheckoutModal`
- Files changed: `apps/mobile/features/shop/CheckoutModal.tsx`
- What was wrong: Form defaulted to dummy phone/address, confirmation screen displayed recomputed `total` after cart cleared (showing only delivery fee), and `_setNotes` was unused.
- What I changed: Cleared dummy phone/address defaults, added empty-cart check in `handleSubmit`, stored `createdOrderTotal` from `result.total`, and wired the delivery notes `TextInput`.
- How I verified: `pnpm --filter mobile typecheck` passed.
- Date/time: 2026-12-21 13:46 +06:00

### [BUG-38] Resolve public Supabase config and clean up connect timeout in mobile call screens
- Files changed: `apps/mobile/features/calls/AudioCallScreen.tsx`, `apps/mobile/features/calls/VideoCallScreen.tsx`
- What was wrong: Call screens passed hardcoded `'https://placeholder.supabase.co'` strings and scheduled a `setTimeout` without clearing it on unmount or hangup.
- What I changed: Used `resolvePublicSupabaseConfig()` from `@pranora/api` and stored the connection timeout in `connectTimerRef` with cleanup on unmount and `handleEndCall`.
- How I verified: `pnpm --filter mobile typecheck` passed.
- Date/time: 2026-12-21 13:47 +06:00

## Fixes found later

### Return to the page the visitor came from on a slow connection
- Files changed: `login`, `signup` and `staff-login` pages, `apps/web/features/auth/OtpStep.tsx`
- What was wrong: Sign in moved on twice. The second move read the address after `?next=` was gone, so on a slow connection people landed on their dashboard.
- What I changed: Only the page's own effect moves on, once.
- How I verified: `tests/browser/login.test.ts`, which failed before the change.
- Date: 2026-12-28

### Let an account without a mobile number log in by phone
- Files changed: `apps/web/app/api/auth/phone/route.ts`, `apps/web/app/api/auth/login/route.ts`, `apps/web/lib/auth-email.ts`, `apps/web/features/auth/AddPhoneCard.tsx`
- What was wrong: The number is saved when the sign up code is entered. An account opened another way, such as with a password link, had none, was told that its number or password was wrong, and had nowhere to add it. A failed account lookup could give the same message.
- What I changed: Dashboards ask for the missing number once, the login message says what to do, and a failed lookup is reported as a server error.
- How I verified: `tests/browser/phone-login.test.ts`, with invented accounts. Not checked against the live database.
- Date: 2026-12-28

### Hide the exact rescue place in the audit log
- Files changed: `apps/web/lib/adminAudit.ts`
- What was wrong: The log hid `location` but not the newer `lat` and `lng` columns, nor `whatsapp` and `licence_number`, so admins reading the log saw the exact place of a rescue.
- What I changed: These columns are hidden too. The entries in the database stay as they are.
- How I verified: `apps/web/lib/__tests__/admin-audit.test.ts`, which failed before the change.
- Date: 2026-12-28

### Close a way out of the site after signing in
- Files changed: `apps/web/lib/safeNextPath.ts`, `apps/web/lib/auth-redirect.ts`
- What was wrong: A link with a tab or line break in `next` (`/%09/other-site`) passed the check, and browsers read it as another website.
- What I changed: Addresses with control characters are refused.
- How I verified: `apps/web/lib/__tests__/safe-next-path.test.ts`
- Date: 2026-12-28

### Find Bangla words in every form in the assistant's search
- Files changed: `packages/api/src/ai/kb/tokenize.ts`, `packages/api/src/ai/kb/kb-index.generated.ts`
- What was wrong: "কুকুর" and "কুকুরের" became different words, and invisible joiners cut words in two.
- What I changed: Endings are removed until none is left, and joiners go before the text is split. The index was rebuilt.
- How I verified: `packages/api/src/ai/kb/__tests__/tokenize.test.ts`, which failed before the change.
- Date: 2026-12-28

### Refuse dates that do not exist
- Files changed: `packages/validation/src` (health, pets, booking, clinics, sitting, training)
- What was wrong: Forms only checked the shape of a date, so 31 February was accepted.
- What I changed: The date must be on the calendar.
- How I verified: `packages/validation/src/__tests__/health-dates.test.ts`, which failed before the change.
- Date: 2026-12-28

### Accept phone numbers typed with Bangla digits
- Files changed: `packages/validation/src/common.ts`, `apps/web/features/shop/CheckoutModal.tsx`
- What was wrong: Bangla digits were removed from a typed number, so ০১৭… became empty and sign in, sign up and the web checkout refused it.
- What I changed: Bangla digits are read as digits. The web checkout cleans the number the way the app does.
- How I verified: `packages/validation/src/__tests__/phone.test.ts`
- Date: 2026-12-28

### Show dates and times in Dhaka time
- Files changed: `packages/i18n/src/formatters.ts` and the pages that passed it a local time
- What was wrong: The shared formatters used the time zone of the device or server, so abroad a due date showed as the day before and visit times were shifted.
- What I changed: They always use Dhaka time, as the booking pages already did.
- How I verified: `tests/e2e/dhaka-dates.e2e.test.ts`, in four time zones.
- Date: 2026-12-28

### Count the age of a pet in full months
- Files changed: `packages/i18n/src/formatters.ts`
- What was wrong: Only the month was compared, so a pet born on 30 November was "1 month" old on 1 December.
- What I changed: A month counts once its day has come, by the calendar in Dhaka.
- How I verified: `tests/e2e/pet-age.e2e.test.ts`
- Date: 2026-12-28

### Say today and tomorrow by the calendar in reminders
- Files changed: `packages/i18n/src/formatters.ts` and the reminder screens of the web and the app
- What was wrong: Started days were counted, so a reminder for tonight said "Tomorrow", and on the web one from last night said "Today".
- What I changed: Days on the calendar in Dhaka are counted.
- How I verified: `tests/e2e/reminder-days.e2e.test.ts`
- Date: 2026-12-28

### Read typed reminder times as Dhaka time
- Files changed: `packages/i18n/src/formatters.ts` and the reminder screens of the web and the app
- What was wrong: A typed time was read in the time zone of the device but shown in Dhaka time, and the app refused Bangla digits.
- What I changed: Typed times are Dhaka times and may use Bangla digits.
- How I verified: `tests/e2e/reminder-days.e2e.test.ts`
- Date: 2026-12-28

### Name the days in the booking form by the calendar in Dhaka
- Files changed: `apps/web/lib/booking.ts`, `apps/web/features/booking/BookingFlow.tsx`
- What was wrong: The date was from Dhaka but its number and weekday from the device, so abroad a button could name one day and book another.
- What I changed: All three come from the date in Dhaka.
- How I verified: `apps/web/lib/__tests__/booking-time.test.ts`, in three time zones.
- Date: 2026-12-28

### Keep long lists in a fixed order from page to page
- Files changed: The admin content, users and audit routes, `listAuditLogs` and `getCallHistory`
- What was wrong: Rows made at the same moment, such as the entries of one change in the audit log, had no fixed order, so the next page could repeat or skip some.
- What I changed: The id decides between rows with the same time.
- How I verified: Types, lint and the existing tests. The queries were not run against a database.
- Date: 2026-12-28

### Add shelters to the header menu
- Files changed: `apps/web/components/siteMenu.ts`, `apps/web/features/map/NearbyMap.tsx`, the map screen and header of the app
- What was wrong: The header had no way to find a shelter, and the app could not show shelters on its map.
- What I changed: A Shelters link opens the map with shelters only. It also works when the map is open already.
- How I verified: `tests/browser/header.test.ts` for the web. The app was not run on a phone.
- Date: 2026-12-28

### Accept shelters for cattle, goats and poultry
- Files changed: `packages/validation/src/shelter.ts`
- What was wrong: The form offers these animals, but the check refused them, so in the app such a shelter could not register and was not told why.
- What I changed: The check knows every animal the database knows.
- How I verified: `packages/validation/src/__tests__/shelter.test.ts`
- Date: 2026-12-28

### Keep one shelter per account
- Files changed: `packages/api/src/shelter`, the shelter registration and dashboard of the web and the app
- What was wrong: The "Update Profile" button opened an empty registration form. Sending it made a second shelter, and with two the dashboard could not load any more.
- What I changed: The button is gone, the form is closed for accounts that have a shelter, and the dashboard also works for accounts that already have two. The database itself still allows a second one.
- How I verified: `packages/api/src/shelter/__tests__/ownShelter.test.ts` and `tests/browser/shelter.test.ts`
- Date: 2026-12-28

### Refuse a second shelter in the database
- Files changed: `supabase/migrations/20261228110000_providers_one_shelter_per_owner.sql`, `supabase/tests/one_shelter_per_owner.sql`, `docs/schema.md`
- What was wrong: Only the form stopped an account from registering a second shelter.
- What I changed: A trigger on `providers` refuses it, also for two requests at the same moment. A rejected shelter can be sent in again, and accounts that already have two can still be reviewed.
- How I verified: All migrations and all database tests in a temporary local Postgres, with Supabase's own parts imitated. Two requests at the same moment were not tested. Not run on the live database.
- Date: 2026-12-28

### Publish drafts and withdraw own adoption listings
- Files changed: `apps/web/app/[locale]/adoption/listings/page.tsx`, `packages/api/src/adoption/index.ts`, the adoption texts
- What was wrong: A saved draft could never be published or removed, and its animal stayed marked as listed already.
- What I changed: A My adoption listings page shows what the person has listed. A draft can be published, and a draft or an open listing can be withdrawn. The existing database rules decide whose listing it is.
- How I verified: `tests/browser/adoption.test.ts`. The app has no such page yet.
- Date: 2026-12-28

### Fix adoption and lost and found screens
- Files changed: the adoption and rescue screens of the web app, the lost and found board of the app, `packages/api/src/adoption/`
- What was wrong: Refresh did nothing for a report opened from a link. View Listing opened only the list. A listing form kept the title and photo of the pet chosen before. An animal of unknown age counted as a baby. People could withdraw an application with one click, and were not told why they could not apply.
- What I changed: Each problem is fixed in its own commit. The filters, texts and photo limits now match what the database accepts.
- How I verified: `tests/browser/adoption.test.ts`, `apps/web/lib/__tests__/age-group.test.ts` and `packages/api/src/adoption/__tests__/age.test.ts`. The app was not run on a phone.
- Date: 2026-12-28

### Lead the admin totals to the right place
- Files changed: `apps/web/app/[locale]/admin/page.tsx`, `apps/web/app/[locale]/admin/content/page.tsx`
- What was wrong: The Shop orders, Open rescues, Pets and Bookings cards all opened the adoption listings.
- What I changed: Shop orders opens the shop orders and Open rescues opens the rescue reports. Pets and Bookings have no list, so they show only their number.
- How I verified: `tests/browser/admin-totals.test.ts`
- Date: 2026-12-29

### Keep the pet owner menu beside the services
- Files changed: `apps/web/components/AppShell.tsx`, `apps/web/components/dashboard/`, `apps/web/features/map/NearbyMap.tsx`
- What was wrong: Opening clinics, services, the shop, adoption, shelters or rescue from the pet owner dashboard lost its sidebar and showed a second menu at the top.
- What I changed: These pages and the pages below them keep the sidebar, and the menu at the top is gone there. Visitors and people working from another dashboard see them as before.
- How I verified: `tests/browser/header.test.ts`
- Date: 2026-12-29

### Save an account even when its photo cannot be stored
- Files changed: `packages/api/src/auth/account.ts`, `apps/web/features/dashboard-consumer/AccountForm.tsx`
- What was wrong: My account stored the photo first. When that failed, the name, number and district were not saved either, and the message did not say that the photo was the problem.
- What I changed: The details are saved first and the photo after them. A photo that cannot be stored has its own message.
- How I verified: `tests/browser/account.test.ts`. Not run against a real database.
- Date: 2026-12-29
