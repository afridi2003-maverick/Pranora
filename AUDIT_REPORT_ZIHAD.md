# Pranora — Security & QA Audit Report

**Auditor role:** Senior QA engineer / security auditor / full-stack developer (automated audit)
**Date:** 2026-12-23
**Branch:** `audit-fixes`
**Scope:** Full monorepo — `apps/web` (Next.js), `apps/mobile` (Expo), `packages/*`, `supabase/` (Postgres + RLS + RPC + Edge Functions).

> **Status: Phase 4 complete — fixes applied, re-tested, and regression-checked on branch `audit-fixes`.**
> 33 fix commits (FIND-01 … FIND-34). See **§0.1 Phase 4 — Fix Results** immediately below for the per-finding status. The original Phase 1–3 findings are preserved unchanged after it for reference.

---

## 0.1 Phase 4 — Fix Results

All fixes are on branch `audit-fixes`, one commit per issue, root-cause changes only.
Every database fix was applied to the throwaway DB and **re-verified over HTTP**; every
code fix type-checks and the full test suite (2 unit + 8 end-to-end flows) passes.
All new SQL is forward-only (`create or replace`, `drop … if exists` + recreate,
`create index if not exists`, `alter … set`, `… not valid`).

**Regression (end of Phase 4):**
- `pnpm -w typecheck` → pass. `pnpm -w test` → pass (all unit + 8 E2E flows).
- Re-ran the full A/B/C attack suite against the patched DB: every previously-successful
  exploit is now blocked. Guard-trigger fixes (FIND-06 provider trust, FIND-18 booking
  price/payment) were confirmed by issuing the live tampering request and reading the row
  back unchanged; the OTP brute-force lockout (FIND-17) and account-enumeration blocks
  (FIND-11) were re-confirmed end-to-end.
- A full from-scratch replay of *all* 60+ migrations needs `pg_cron`/`pg_net`, which the
  local `postgis` image lacks; each Phase-4 migration was instead applied in order onto the
  fully-migrated schema and verified. The official Supabase image (DB #2) has these
  extensions if a clean replay is wanted in CI.

### Fixed (verified)

| Finding | Severity | Commit | Fix summary |
|---|---|---|---|
| FIND-01 | Critical | `8bd26af` | `current_user` check in booking RPCs was a no-op under `SECURITY DEFINER`; use `session_user` + explicit `auth.uid() is null` guards. |
| FIND-02 | Critical | `eb3a860` | NULL-comparison auth bypass (incl. pet theft) across 5 definer fns; explicit null guard + `is distinct from`. |
| FIND-03 | Critical | `3194586` | `lost_found_board` view made `security_invoker` and read-only. |
| FIND-04 | High | `f9305d0` | `create_booking` validates past time, pet/address ownership, availability rule, slot within open hours. |
| FIND-05 | High | `23f6a14` | `record_cash_payment` no longer takes price from the client; rejects amount mismatch. |
| FIND-06 | Critical | `5eac386` | `SECURITY INVOKER` guard trigger forces provider verification/is_government/rating safe on client writes. |
| FIND-07 | High | `7efe5dd` | Booking read/update scoped to the owning provider/vet; removed NULL-poisoned OR terms. |
| FIND-08 | High | `79cfac5` | Guard trigger blocks direct client INSERT into `orders`; all go through `create_shop_order`. |
| FIND-09 | High | `ae3e4e3` | Schedule/exception RPCs scoped to location owner/vet; `delete_availability_exception` had no auth. |
| FIND-10 | High | `1231e95` | Urgent rescue reports errored on every high/critical filing; fixed column refs + notify() auth. |
| FIND-11 | High | `db00b05` | `check_signup_duplicates` restricted to `service_role`; signup route returns one generic duplicate message. |
| FIND-12 | High | `f9a4d09` | Pet reads scoped to owner and the handling provider/vet. |
| FIND-13 | High | `133d9c8` | `rescuer_profiles` exact location not readable by others; discovery via coarse `nearby_rescuers`. |
| FIND-14 | Critical | `c06995c` | Revoked client `EXECUTE` (incl. `PUBLIC`) on internal trigger/cron/notify functions. |
| FIND-16 | High | `9de2bfe` | `get_booking_invoice` bad column refs; join `services`/`provider_locations`. Owner gets invoice, non-owner 400. |
| FIND-17 | High | `e725a31` | OTP attempt counter was rolled back by `RAISE`; now `RETURN`s failure so the count persists and locks out. |
| FIND-18 | Medium | `a693294` | Consult fee from `vets.consultation_fee`; guard trigger keeps booking price/payment server-controlled. |
| FIND-19 | Medium | `0838837` | Ownership checks on `schedule_booking_reminders`/`initiate_call`; random video room name. |
| FIND-20 | Low | `97f75ab` | `user_roles` INSERT policy no longer lets a user self-request `admin`. |
| FIND-21 | Low | `e4acf01` | DB `CHECK` caps `bookings.problem_note` at 2000 chars. |
| FIND-22 | — | `5ad7edd` | `get_adoption_matches` smallint↔integer mismatch + ambiguous `listing_id`; cast + `#variable_conflict use_column`. |
| FIND-23 | — | `964c950` | `merge_animal_reports` wrote `rescue_case_updates.notes` → correct column `note`. |
| FIND-24 | — | `e306512` | `register_shelter` inserted non-existent `provider_locations.division_id`/`district_id`; dropped. |
| FIND-25 | — | `1f3cbd0` | Reminders cron used a non-existent `extensions.http_post(...)` → `net.http_post` (needs `pg_net`; signature-corrected). |
| FIND-26 | High | `962c173` | Booking flow fabricated success on real failure; simulation now only in genuine demo mode. *(remainder below)* |
| FIND-28 | High | `52dcfa4` | Email-verify code was offline-brute-forceable from the cookie; keyed HMAC needs the server secret. |
| FIND-29 | Medium | `52dcfa4` | Verification signing secret no longer falls back to `SMTP_PASS`/service-role key. |
| FIND-32 | High | `60dcd0d`, `3dcfd03` | `send-sms`: caller-secret auth, no wildcard CORS, no OTP logging, no fake success. `send-reminders` won't mark done on notify failure. *(remainder below)* |
| FIND-33 | Medium | `9133ab5` | Added CSP + HSTS; dropped `image/avif`. *(eslint remainder below)* |
| FIND-34 | Low | `479d85b`, `216c2f7`, `74fe841`, `173ab9e` | Pinned `search_path` on 6 definer fns; SMS opt-in by default; removed `profiles.full_name_bn`/`preferred_locale` refs; indexed all 61 unindexed FKs. |

### Not a bug (correction to Phase 3)

- **FIND-15 (pet-taxi "100% broken") — false positive.** My Phase-2 test sent invalid `vehicle_type` values (`car`, `cng`, …). The real app uses `bike_carrier` / `ac_car` / `van`, which all succeed (verified 200 for each). No code change; `request_pet_taxi` works as shipped.

### Not fixed — needs your action / a decision

Larger product/architecture decisions, feature work needing real third-party credentials I must not use, or changes that would alter working demo-mode behaviour. Each is left with guidance rather than a risky partial change.

- **FIND-27 — server-side authz for admin/provider pages. ✅ RESOLVED by PR #101 (re-verified 2026-12-25).** The admin panel now enforces authorization server-side. Every `/api/admin/*` route (`users`, `stats`, `content`, `announcements`, `users/[id]`) calls `requireAdmin` ([apps/web/lib/adminAuth.ts](apps/web/lib/adminAuth.ts)) as its first statement — it validates the Supabase JWT via `auth.getUser(token)`, then checks a `verified` admin role + active, non-blocked account using the service-role client — before any data access. The RLS/RPC-backed admin actions (payouts, refunds, verifications, moderation, rescue, audit) are enforced in the database: `process_provider_payout`, `process_payment_refund`, `review_animal_report`, `moderate_content` all require `public.is_admin()` (raise `Unauthorized`), and the direct-write actions (`verifyRoleRequest`/`verifyProvider`/`verifyProviderDocument`/`listAuditLogs`) are gated by `is_admin()` RLS on `user_roles`/`providers`/`provider_documents`/`audit_logs` plus the `guard_provider_trust_fields` trigger that blocks provider self-verification. The client `RoleGate` is now UX only — data is protected regardless of demo mode (no valid JWT → 401). *Optional hardening:* `verified_by`/`adminId` is written from the client, so an already-authorized admin could record someone else's id; set it from `auth.uid()` server-side (cosmetic — `audit_logs` is the authoritative, append-only trail).
- **FIND-30 — online payment (SSLCommerz) non-functional / demo-success forgeable.** Real server-side IPN + signature verification needs SSLCommerz sandbox credentials and gateway testing (safety rules forbid real payments). Build `/api/payments/ipn`, verify the signature server-side, never trust client status, gate the mock redirect behind a non-production flag.
- **FIND-31 — 95 vulnerable deps / Next 15 upgrade.** Next 14→15 is a major bump (your §10 flagged it for its own branch) and cannot be safely validated here. On a dedicated branch: Next ≥ 15.5.x (clears 3 critical image-optimizer advisories), bump `zod`/`postcss`, triage the mobile chain. AVIF is already disabled (FIND-33) in the meantime.
- **FIND-26 (remainder) — demo-mode fabrication beyond the booking flow.** The AI assistant's `confirmProposedBooking` still reports "booked" without persisting; several pages pass a `null` client to render mock data; ~40 swallowed-error fallbacks in `packages/api/src`. Part of a deliberate demo scaffold — recommend an explicit `NEXT_PUBLIC_DEMO_MODE` flag, off in production, with fabrication paths compiled out.
- **FIND-32 (remainder) — `rescue-alert` per-report authz. ✅ FIXED (2026-12-25).** The `urgent_report` path now authorizes per report: after authenticating the caller it loads `animal_reports.reporter_id` and allows the dispatch only for the `service_role`, the report's own reporter, or a verified reviewer (`admin`/`superadmin`/`shelter` — same authority as `review_animal_report`); anyone else gets 403 (404 if the report doesn't exist). This closes the push/SMS spam-on-arbitrary-reports vector. Escalation already required `service_role`.
- **FIND-33 (remainder) — eslint.** `eslint.ignoreDuringBuilds` left `true` (eslint isn't installed; flipping it now breaks `next build`). Add eslint + config, fix violations, then set it `false`.
- **FIND-34 (remainder).** (a) `BookingFlow` slot times use `toISOString()` (UTC) not Asia/Dhaka — display-only; left to avoid touching slot logic blind. (b) No `storage.objects` RLS — but no code uses Storage yet; write bucket policies when uploads are wired. (c) `docs/ui-api-tasks.md` plans `NEXT_PUBLIC_GEMINI_API_KEY` (would ship a key to browsers) — keep the key server-side.

---

## 0. How to read this report

Each finding is tagged:

- **Confirmed** — reproduced at runtime (real HTTP request to the API / database, or observed in the running app) and the effect verified by reading back the stored state.
- **Suspected** — found by reading code or by static analysis of database functions, but not run to ground at runtime (usually because the feature needs a production integration, or the broken object is only reachable through a flow I did not drive end-to-end).

Severity: **Critical** (anyone can take over data/money or cause mass harm), **High** (serious auth/integrity/privacy break or a core feature is fully broken), **Medium** (real issue, limited blast radius), **Low** (hardening / quality).

**Environment used for testing (all local, dummy data only — no production, no real payments/SMS/emails):**

| Component | Detail |
|---|---|
| DB #1 | Throwaway `postgis/postgis:15-3.4` + a hand-written Supabase auth/cron/storage shim + PostgREST v16.8, all on localhost. Used for the live HTTP attack suite. |
| DB #2 | The **official** `public.ecr.aws/supabase/postgres:15.20.0.009` image, with the real Supabase default privileges and roles. Used to re-confirm the highest-severity findings on a faithful Supabase setup, and to statically check every PL/pgSQL function with `plpgsql_check`. |
| Migrations | All 60 files in `supabase/migrations/` applied cleanly to DB #2 (one, `20261119060000_notifications_reminders_cron.sql`, needs `pg_net`, which is present in the official image). |
| Web app | The dev server you already had running on `localhost:3000`, in **demo mode** (the local `.env.local` anon key is a placeholder, so the browser talks to no real backend). |
| Seeded actors | `anon` (no token), `alice`, `bob` (owners), `prov` (provider, owns "Audit Clinic"), `rogue` (a different provider), `admin`, plus a `service_role` token used only to read back DB state. |

**Caveats / not fully tested** are listed in §9.

---

## 1. System inventory

### 1.1 Tech stack
- **Monorepo:** Turborepo + pnpm 12.18.0.
- **Web:** Next.js 14.2.35 (App Router, `apps/web`), React 18, Tailwind, next-intl-style `[locale]` routing (`bn` default, `en`).
- **Mobile:** Expo 51 / React Native 0.74.5 (`apps/mobile`).
- **Styleguide:** Vite (`apps/styleguide`).
- **Shared packages:** `@pranora/api` (data layer), `@pranora/validation` (zod), `@pranora/i18n`, `@pranora/types`, `@pranora/ui`.
- **Backend:** Supabase — Postgres 15 + PostGIS, Auth, Storage, PostgREST, `pg_cron`, `pg_net`, and 4 Edge Functions (`rescue-alert`, `send-email`, `send-reminders`, `send-sms`).
- **Payments:** SSLCommerz (intended; see FIND-30, currently non-functional).

### 1.2 The real API surface
There are only three first-party HTTP endpoints in Next:
- `POST /api/auth/signup`
- `GET|POST /api/email/verification`
- `GET /api/health`
(plus `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, `llms.txt`.)

**Everything else goes straight from the browser to Supabase PostgREST** — ~70 tables under RLS and ~79 `SECURITY DEFINER` RPC functions. **This RLS/RPC layer is the real API and is where almost all of the serious findings are.**

### 1.3 Roles
`owner, rescuer, shelter, adoption_lister, vet, provider, admin` — held in `user_roles` (composite PK `user_id, role`), checked via `has_role()` / `is_admin()`.

### 1.4 Pages
~70 pages under `apps/web/app/[locale]/**` (home, pets, clinics, services + sub-services, shop + orders, adoption, rescue, assistant, booking/invoices, provider/shelter/admin dashboards, auth, vaccination, sitting, training, etc.). All 70 build successfully (see §3).

### 1.5 Main user flows
Sign up / verify email → browse clinics & services → book (slot/serial) → pay (cash or online) → consult/call → review; shop order → pay → fulfil → cancel/refund; report lost/found or rescue → rescuer/shelter workflow → adoption; provider onboarding → schedule → payouts; admin verification/refunds/payouts.

---

## 2. Executive summary

The app is feature-rich and the **business-logic guards that exist are mostly good** — stock decrement, slot locking, order cancellation, and quantity/price validation all held up under concurrency and tampering (see §6). The **web API routes** (`signup`, `email/verification`) validate input well and fail safe.

**However, the database authorization layer is broken in a way that is systemic and critical.** A single copy-pasted idiom —

```sql
if current_user not in ('postgres','supabase_admin') and auth.uid() <> <owner> then
    raise exception 'permission denied';
end if;
```

— appears across many `SECURITY DEFINER` functions. Inside a `SECURITY DEFINER` function owned by `postgres`, **`current_user` is always `postgres`**, so the check is a no-op: the `raise` is never reached. These functions are granted to `anon`. The result is that **an unauthenticated attacker can cancel, complete, reschedule, and mark-as-paid anyone's bookings, create bookings as other users, steal any pet, and delete rescue reports.** Several of these were reproduced on the official Supabase image, not just the shim.

Separately, a number of **core features are simply broken** (they reference columns/relations that do not exist) and will error for every user: invoices, pet-taxi, urgent-rescue-report filing, adoption matching, shelter registration, and the reminders cron.

**Counts**

| Severity | Count |
|---|---|
| Critical | 6 |
| High | 11 |
| Medium | 9 |
| Low | 7 |
| **Total** | **33** |

Plus 95 dependency vulnerabilities from `pnpm audit` (6 critical / 58 high / 26 moderate / 5 low), almost all via Next.js 14.2.35 and the mobile toolchain.

---

## 3. Build / tooling results

| Check | Result |
|---|---|
| `pnpm install --frozen-lockfile` | **PASS** |
| `pnpm typecheck` (`turbo typecheck --force`, 7/7) | **PASS** |
| `pnpm test` (E2E flow runner, mock-based) | **PASS** 8/8 |
| Unit tests (`node --test __tests__/*.test.ts`) | **PASS** 77/77 |
| `next build` (production, isolated worktree) | **PASS** (exit 0, all ~70 routes compiled) |
| `pnpm lint` | **NOT RUN — eslint is not installed** (pre-existing BUG-22 in `bug_report_by_Brehat.md`). `next.config.mjs` also sets `eslint.ignoreDuringBuilds: true`, and CI has no lint job. → FIND-33 |
| `pnpm audit --prod` | **FAIL** — 95 vulnerabilities (6 critical, 58 high, 26 moderate, 5 low). → FIND-31 |
| All 60 migrations on official Supabase image | **PASS** (clean apply) |
| `plpgsql_check` over all PL/pgSQL functions | **7 functions with hard errors** (see FIND-18..24) |

---

## 4. CRITICAL findings

---

### FIND-01 — Anyone (logged out) can cancel / complete / reschedule / mark-paid ANY booking — `SECURITY DEFINER` auth no-op
**Severity: Critical — Confirmed (reproduced on both DBs)**

**Where:**
- `supabase/migrations/20261119100000_bookings_rpcs.sql` → `cancel_booking` (~:553), `reschedule_booking` (~:622), `create_booking` (~:308)
- `supabase/migrations/20261119170000_booking_lifecycle.sql` → `update_booking_status` (~:40,:50)
- `supabase/migrations/20261119180000_cash_payments.sql` → `record_cash_payment` (~:31)

**Root cause:** The authorization guard uses `current_user not in ('postgres','supabase_admin')`. These are `SECURITY DEFINER` functions owned by `postgres`, so `current_user` is **always** `postgres` → the condition is always false → the `raise exception` never runs. The functions are `EXECUTE`-granted to `anon`.

**Reproduce (no auth token at all):**
```
POST /rpc/cancel_booking        {p_booking_id: <bob's booking>, p_reason:'attack'}  → 200 "Booking cancelled successfully"
POST /rpc/record_cash_payment   {p_booking_id: <bob's booking>, p_amount: 1}        → 200 paid, price=1
POST /rpc/update_booking_status {p_booking_id: <bob's booking>, p_status:'completed'}→ 200
POST /rpc/reschedule_booking    {p_booking_id: <bob's booking>, p_starts_at:'2020-01-01'} → 200 (status reset to pending)
```
State read-back confirmed: `status=cancelled_by_provider`, `payment_status=paid, price=1`, `status=completed`, `starts_at=2020-01-01`.

**Expected vs actual:** Expected 401/403 for an anonymous caller. Actual: 200 and the row is mutated.

**Fix (Phase 4):** Replace the `current_user` idiom everywhere with a real check against `auth.uid()` / `auth.role()` and `is_admin()`, e.g. `if auth.uid() is null or (auth.uid() <> v_owner and not is_admin()) then raise ...`. Grep the whole migrations tree for `current_user` and fix each site. Add a regression test that calls each as `anon`.

---

### FIND-02 — Anyone (logged out) can steal any pet — `transfer_pet_ownership` NULL-comparison bypass
**Severity: Critical — Confirmed (reproduced on both DBs)**

**Where:** `supabase/migrations/20261118230000_*.sql` → `transfer_pet_ownership`.

**Root cause:** Guard is `if auth.uid() <> v_current_owner_id and not is_admin() then raise ...`. For an anonymous caller `auth.uid()` is `NULL`, and `NULL <> x` is `NULL` (not `true`), so the branch is skipped and the transfer proceeds.

**Reproduce:**
```
POST /rpc/transfer_pet_ownership {p_pet_id:<bob's pet>, p_to_user_id:<alice>, p_reason:'adoption'}  (no token) → 204
→ pets.owner_id is now alice
```
Re-confirmed on the official Supabase image (`set role anon; select transfer_pet_ownership(...)` → owner changed).
Note: the *authenticated* path is correctly blocked — Alice transferring Bob's pet returns `permission denied` (the guard works when `auth.uid()` is non-null). The hole is specifically the anonymous/NULL path.

**Fix:** Reject when `auth.uid() is null`, and use `is distinct from` instead of `<>`. Audit every function using the `auth.uid() <> …` idiom the same way (share_sighting_contact, respond_to_assignment, submit_adoption_followup, upsert_rescuer_profile, cancel_shop_order, init_order_online_payment, set_call_recording_consent, init_online_payment, request_payment_refund, request_provider_payout, create_shop_order, get_booking_invoice).

---

### FIND-03 — Anyone (logged out) can delete rescue / lost-found reports via the `lost_found_board` view
**Severity: Critical — Confirmed (reproduced on both DBs)**

**Where:** `lost_found_board` view (not `security_invoker`, owned by `postgres`); underlying table `animal_reports`.

**Root cause:** The view is a plain (non-`security_invoker`) view owned by `postgres`, and Supabase default privileges grant `anon` full `arwdDxt` (incl. DELETE) on new tables/views. A DELETE through the view runs as the view owner and bypasses `animal_reports` RLS.

**Reproduce:**
```
DELETE /lost_found_board?id=eq.<bob's lost report>   (no token) → 200, row returned
→ animal_reports: 0 rows left
```
Re-confirmed on the official image (`set role anon; delete from lost_found_board returning id;` → `DELETE 1`).

**Fix:** Recreate the view `WITH (security_invoker = true)`, and `REVOKE INSERT/UPDATE/DELETE` on it from `anon`/`authenticated`. Review every view in the schema for the same exposure, and tighten the default-privilege grants (see FIND-14).

---

### FIND-04 — Anyone (logged out) can book on behalf of other users, free, in the past, outside hours
**Severity: Critical — Confirmed**

**Where:** `create_booking` (`20261119100000_bookings_rpcs.sql`).

**Root cause:** Combines FIND-01 (anon allowed) with missing validation. When called anonymously it attributes the booking to a fallback profile (the oldest profile). It does not verify the slot lies within an availability rule, does not reject past dates, and does not check that `p_pet_id`/`p_address_id` belong to the caller.

**Reproduce (all returned 200 and created rows):**
```
anon create_booking (future slot)              → owner_id = <some real user>, price 800
create_booking starts_at 2020-01-01            → booked in the past
create_booking 9pm (no availability rule)      → booked outside any schedule
create_booking p_pet_id = <another user's pet> → booked with someone else's pet
```

**Fix:** Require `auth.uid()`; validate the slot against `availability_rules`/`availability_exceptions`; reject `starts_at <= now()`; verify pet/address ownership.

---

### FIND-05 — `record_cash_payment`: attacker sets the price and marks paid
**Severity: Critical — Confirmed**

**Where:** `record_cash_payment` (`20261119180000_cash_payments.sql`).

**Root cause:** No auth (FIND-01) **and** it writes `price = p_amount` from the client with no check that the amount matches the service price (only negatives are rejected).

**Reproduce:** `record_cash_payment(<booking>, 1)` (no token) → booking `payment_status=paid, price=1`.

**Fix:** Require provider/admin auth; derive the amount from the booking/service, do not accept it from the client; validate against the owed amount.

---

### FIND-06 — Self-registration as a *verified, government* provider / self-verification
**Severity: Critical — Confirmed**

**Where:** RLS `providers` insert & "update owner or admin" policies.

**Root cause:** The providers insert/update policies let the owner set trust-bearing columns directly.

**Reproduce:**
```
alice POST /providers {verification:'verified', is_government:true, rating_avg:5, rating_count:999, name_en:'Fake Govt Hospital'} → 201
prov  PATCH /providers?id=eq.<own>  {verification:'verified', is_government:true}                                           → 200
```
A normal user can stand up a fake "verified government hospital" that will appear trusted to pet owners.

**Fix:** Restrict `verification`, `is_government`, `rating_avg`, `rating_count` to admin-only (column-level policy or a trigger that rejects non-admin changes to those columns; funnel verification through the existing admin flow).

---

## 5. HIGH findings

---

### FIND-07 — Any provider/vet can read and modify ALL bookings (not just their own)
**Severity: High — Confirmed**

**Where:** RLS on `bookings`.

**Reproduce:** `rogue` (a provider unrelated to the booking) `GET /bookings` returns other owners' bookings (codes, owner_ids, prices); `rogue PATCH /bookings?id=eq.<bob's>` `{status:'cancelled_by_provider'}` → 200 (row changed). `update_booking_status` on another provider's booking also succeeds.

**Fix:** Scope provider SELECT/UPDATE policies to bookings where the provider owns the location/service; scope owner policies to their own rows and to non-trust columns only.

---

### FIND-08 — Customers can create orders with arbitrary total and `payment_status='paid'`
**Severity: High — Confirmed**

**Where:** RLS `orders` "customer insert own".

**Reproduce:** `alice POST /orders {total:1, payment_status:'paid', status:'delivered', …}` → 201. (The proper RPC `create_shop_order` validates correctly — see §6 — but the direct table insert bypasses it.)

**Fix:** Remove direct INSERT on `orders` from `authenticated`; force all order creation through `create_shop_order`. Same review for `online_consultations`, `sitting_bookings`, `training_bookings`, and any table where the owner can write price/payment columns directly.

---

### FIND-09 — Any provider/vet can overwrite another clinic's entire schedule
**Severity: High — Confirmed**

**Where:** `save_schedule_rules` / `add_availability_exception` (and `delete_availability_exception`).

**Reproduce:** `rogue save_schedule_rules(p_location_id=<Audit Clinic, not rogue's>, …)` → 200, the clinic's rules replaced. Anonymous `delete_availability_exception(<Audit Clinic's holiday>)` → 200, deleted.

**Fix:** Verify the caller owns the location/provider before writing; require auth.

---

### FIND-10 — Urgent (high/critical) rescue reports cannot be filed — broken trigger blocks a safety feature
**Severity: High — Confirmed**

**Where:** `notify_urgent_rescue_report` (trigger `trg_animal_reports_urgent_alert` on `animal_reports`); references `providers.verified` and `providers.district_id`, **neither column exists**.

**Reproduce:** `alice POST /animal_reports {urgency:'low', …}` → 201 (OK). `alice POST /animal_reports {urgency:'critical', …}` → **400 `column p.verified does not exist`**. The AFTER/row trigger fires for high/critical urgency and errors, rolling back the insert. `plpgsql_check` confirms the bad column reference at line 49.

**Impact:** The most time-critical reports (injured/critical animals) are exactly the ones that fail to save.

**Fix:** Correct the column names (likely `verification`/`upazila_id`/a joined district) or guard the lookup; add a test that files a critical report.

---

### FIND-11 — Account / contact enumeration (RPC + signup route)
**Severity: High — Confirmed**

**Where:** `check_signup_duplicates` (anon-executable) and `apps/web/app/api/auth/signup/route.ts`.

**Reproduce:** anon `check_signup_duplicates(p_phone, p_email)` → `{phone_exists:true/false, email_exists:…}`. The signup route likewise returns `DUPLICATE_PHONE` vs `DUPLICATE_EMAIL` (409) distinguishing which identifier is registered. Lets an attacker enumerate which phones/emails have accounts.

**Fix:** Do not expose per-field existence to unauthenticated callers; return a single generic message; rate-limit; consider requiring a captcha/throttle on signup.

---

### FIND-12 — Any authenticated user can read every pet's full record (notes, microchip, allergies)
**Severity: High — Confirmed**

**Where:** RLS `pets` "authenticated read active".

**Reproduce:** `alice GET /pets?select=name,owner_id,notes,microchip_no` → returns Bob's pets including private fields. (Profiles are correctly restricted — anon gets `[]`, Alice sees only her own row — so the fix pattern exists in the codebase already.)

**Fix:** Scope the pets SELECT policy to `owner_id = auth.uid()` (plus provider/vet access only to pets involved in their bookings).

---

### FIND-13 — Rescuer exact GPS location readable by any authenticated user
**Severity: High — Confirmed**

**Where:** RLS `rescuer_profiles`; also `nearby_rescuers` is anon-executable.

**Reproduce:** `alice GET /rescuer_profiles?select=user_id,base_location` → returns exact PostGIS point of other rescuers. Exposes volunteers' home/base coordinates.

**Fix:** Do not expose raw `base_location`; return only coarse area or distance via a vetted RPC; restrict the table SELECT.

---

### FIND-14 — Over-broad Supabase default privileges to `anon`/`authenticated`
**Severity: High — Confirmed (systemic root cause)**

**Where:** Default privileges grant `anon`, `authenticated` full `arwdDxt` on all tables and `EXECUTE` on all functions. This is what turns FIND-03 and the `SECURITY DEFINER` grants into exploitable holes, and why ~79 definer functions (incl. cron/internal ones like `escalate_unreviewed_rescue_reports`, `process_due_adoption_followups`, `alert_nearby_users_for_lost_found`, `has_role`, `is_admin`) are callable by `anon`.

**Reproduce:** `anon escalate_unreviewed_rescue_reports()` → 200 (runs an internal cron job).

**Fix:** Add a migration that `REVOKE`s table write grants and blanket function `EXECUTE` from `anon`/`authenticated`, then `GRANT EXECUTE` back only on the functions that are genuinely public. Keep internal/cron functions `postgres`/`service_role` only. (This single migration neutralises a large share of the critical findings; do it alongside the per-function fixes, not instead of them.)

---

### FIND-15 — Pet-taxi feature is 100% broken (every request rejected)
**Severity: High — Confirmed**

**Where:** `request_pet_taxi` vs table `pet_taxi_rides`. The function inserts `vehicle_type` values like `car`/`cng`/`ambulance`/`standard`/`microbus`, but the table CHECK allows only `bike_carrier`/`ac_car`/`van`.

**Reproduce:** every vehicle type → `400 new row ... violates check constraint pet_taxi_rides_vehicle_type_check`.

**Fix:** Align the function's allowed vehicle types with the table constraint (or widen the constraint), in both `bn`/`en` option lists in the UI too.

---

### FIND-16 — Booking invoice is always broken
**Severity: High — Confirmed**

**Where:** `get_booking_invoice` references `ps.name_en` (column does not exist on that alias) and then reads an unassigned record. `plpgsql_check` flags line 16 + lines 26–40.

**Reproduce:** owner reading their own invoice → `400 column ps.name_en does not exist`. The invoice page (`apps/web/app/[locale]/invoices/[id]/page.tsx`) additionally passes `null` as the client (FIND-26), so it never even reaches this.

**Fix:** Correct the column reference (join `provider_services`/`services` for the localized name) and assign the record before use.

---

### FIND-17 — OTP email code is brute-forceable (DB RPC attempts counter never persists)
**Severity: High — Confirmed**

**Where:** `confirm_email_verification` (`20261221100000_*.sql`, ~:332). The function increments `attempts` then `raise exception` on a wrong code — but the `raise` rolls back the increment, so the counter never advances.

**Reproduce:** authenticated user, 12 consecutive wrong codes all returned "Invalid verification code (N attempts remaining)" with **N unchanged** across all 12, then the correct code succeeded. No lockout ever applies → a 6-digit code (10⁶) is brute-forceable.

**Fix:** Persist the attempt count outside the aborted transaction (e.g. update-then-check in a separate statement, or use a `SECURITY DEFINER` helper that commits the counter via a separate mechanism), and lock the challenge after N failures.

---

### (dependency) FIND-31 is cross-referenced here — see §8.

---

## 6. Business-logic tests — what held up (and what didn't)

These were run as real HTTP requests with state read-back. **The following behaved correctly** (good news — no finding):

| Test | Result |
|---|---|
| 4 concurrent bookings on the same slot | 1 succeeded, 3 → "Selected slot is no longer available" ✅ |
| 10 concurrent orders, stock = 4 | exactly 4 succeeded, stock → 0 ✅ |
| Cancel order restores stock | stock 0 → 1 ✅ |
| Order qty −3 / 0 / 1.5 / 99(>stock) | all rejected with clear errors ✅ |
| Negative delivery fee | rejected ✅ |
| Anonymous order / cancel | rejected ("Authentication required") ✅ |
| Cancel someone else's order | rejected ("Unauthorized") ✅ |
| Double-cancel | rejected ("Cannot cancel order in cancelled status") ✅ |
| Direct self-grant of admin role (`user_roles` insert `status:'verified'`) | blocked by RLS ✅ |
| SQL injection in PostgREST filters | parameterized, no injection ✅ |
| Invalid UUID / wrong type to RPCs | clean 400, no stack trace ✅ |

**The following are findings (Medium unless noted):**

### FIND-18 — Price tampering on consults and owner-set booking price
**Medium — Confirmed.** `create_online_consultation(p_fee_bdt:1)` → 200 (client sets the fee). Owner can `PATCH /bookings` own row to `price:1, payment_status:'paid'`. Fix: derive fees server-side; forbid owner writes to price/payment columns.

### FIND-19 — Reminders/calls can be attached to other users' bookings; guessable video room
**Medium — Confirmed.** `alice schedule_booking_reminders(<bob's booking>)` → 200 (and `on conflict do update` can overwrite Bob's reminders). `alice initiate_call(<bob's booking>)` → 200 with `room_name = pranora-video-99999999` (first 8 chars of the booking UUID — guessable, and no owner/vet id recorded). Fix: ownership check; use a random room token.

### FIND-20 — Self-request of `admin` role (spam / queue pollution)
**Low — Confirmed.** `alice POST /user_roles {role:'admin', status:'pending'}` → 201. Can't self-approve (good), but can spam the admin verification queue and, combined with FIND-11, probe. Fix: rate-limit role requests; restrict which roles are self-requestable.

### FIND-21 — No max length on free-text booking note
**Low — Confirmed.** `create_booking` accepted a 1 MB `p_problem_note`. Minor storage/DoS. Fix: length cap in zod + DB.

---

## 7. Other broken database objects (static analysis — `plpgsql_check`)

All **Suspected** (flagged by static analysis on the official image; not each driven to runtime, but the referenced columns/relations genuinely do not exist):

### FIND-22 — `get_adoption_matches` broken
Result-type mismatch at line 12 and `_tmp_adoption_matches` never created (lines 57/93/100). The adoption matching feature will error.

### FIND-23 — `merge_animal_reports` broken
References `rescue_case_updates.notes` (no such column).

### FIND-24 — `register_shelter` broken
References `provider_locations.division_id` (no such column) → shelter onboarding will fail.

### FIND-25 — `trigger_send_reminders` broken (reminders cron)
Calls `extensions.http_post(url, headers, body)` with a signature that does not exist → the `*/15` reminders cron job errors every run. (`update_app_release_config` also has an `invalid uuid "default"` path.)

> Note: `audit_row_change` is flagged by `plpgsql_check` for `NEW.id`/`NEW.user_id` on tables lacking those columns, but my runtime inserts into `providers`, `user_roles`, and `animal_reports` all **succeeded**, so it is not fatally blocking writes. It may be silently skipping audit fields — worth a closer look, but I did not confirm a failure, so it is not counted as a finding.

---

## 8. Web app, Edge Functions, config, dependencies

### FIND-26 — Pages and API helpers fabricate success / show mock data instead of failing
**High — Confirmed (code) / Confirmed (UI for admin pages)**

- `apps/web/features/booking/BookingFlow.tsx:285` — a bare `catch {}` around `createBooking` **fabricates a booking code even when a signed-in user's real booking was rejected**, so the user sees "booked" when nothing was booked. Line 299 calls `createPaymentSession(null as any, …)`.
- Pages that pass `null` as the Supabase client (so they never touch the backend and render fake data/success): `admin/payouts`, `admin/refunds`, `invoices/[id]`, `provider/payouts`, `features/training/BookTrainingModal.tsx`, `features/training/TrainingList.tsx`.
- ~40 swallowed-error sites in `packages/api/src` fall back to fake success/mock data — worst in `payments/payouts.ts`, `payments/refunds.ts`, `payments/invoices.ts`, `clinics/*`, `sitting/index.ts`, `training/index.ts`, `shop/index.ts`, `ai/index.ts`.
- `packages/api/src/ai/index.ts` `confirmProposedBooking` tells the user "successfully booked" with an invented code though nothing is booked.

**Browser-confirmed:** `/bn/admin/refunds` renders a full refund queue with fabricated customer names, phone numbers, transaction IDs and "refund disbursed" admin notes; `/bn/provider/payouts` renders the withdrawal dashboard — both with **no login** (demo mode). See FIND-27.

**Fix:** Remove fallback fabrication; surface real errors; stop passing `null` clients; gate demo/mock behind an explicit, non-production flag.

### FIND-27 — Admin/provider pages are gated only on the client; demo mode exposes them
**High — Confirmed.** `apps/web/app/[locale]/admin/layout.tsx` only hides content when `isConfigured && (!isAuthenticated || !isAdmin)`. In demo mode (`isConfigured=false`) the guard is skipped and admin pages render. Even configured, the gate is client-side React (no server-side authorization) — the data protection relies entirely on RLS, which §4–5 shows is weak. Fix: enforce authorization server-side (middleware / server components checking the session + role), independent of the client gate.

**✅ Resolved (PR #101, re-verified 2026-12-25).** [apps/web/lib/adminAuth.ts](apps/web/lib/adminAuth.ts) adds `requireAuth`/`requireAdmin`; all five `/api/admin/*` routes call `requireAdmin` as their first statement before touching the service-role client. Privileged RPCs (`process_provider_payout`, `process_payment_refund`, `review_animal_report`, `moderate_content`) check `public.is_admin()` and raise `Unauthorized`; the verification/audit actions that write tables directly are gated by `is_admin()` RLS on `user_roles`/`providers`/`provider_documents`/`audit_logs` (plus the `guard_provider_trust_fields` trigger blocking provider self-verification). The client-side `RoleGate` is now cosmetic, and demo mode can no longer reach admin data (no valid JWT → 401). The data layer itself was also hardened in Phase 4 (§4–5 fixes), so the earlier "RLS is weak" caveat no longer applies.

### FIND-28 — Email-verification Next route: state lives only in a client cookie, and the code is recoverable from it offline
**High — Confirmed.** `apps/web/app/api/email/verification/route.ts` keeps the cooldown and attempts counter only inside the HMAC-signed `pranora_email_verif` cookie. Dropping/replaying the cookie resets both (email bombing + attempt reset). Worse, the cookie's cleartext payload contains `id` and `email`, and `codeHash = sha256(id:email:code)` — so the 6-digit code can be brute-forced **offline** from the cookie. I recovered a code from a crafted cookie in **~8 seconds** (10⁶ hashes) in a local PoC. Fix: store challenges server-side (table keyed by user/email), never ship the code hash to the client, enforce cooldown/attempts server-side.

### FIND-29 — Email-verification signing secret falls back to the SMTP password / service-role key
**Medium — Confirmed (code).** `getSigningSecret()` falls back to `SMTP_PASS` then `SUPABASE_SERVICE_ROLE_KEY`, and to a hardcoded dev string when not production. Couples unrelated secrets; a leak of one compromises the other. Fix: require a dedicated `EMAIL_VERIFICATION_SECRET`.

### FIND-30 — Online payment is non-functional and "demo-success" is forgeable
**High — Suspected (code).** `ipnUrl` points to `/api/payments/ipn` which does not exist; `initiateSSLCommerzSession` is never called; the client `buildGatewayUrl` always uses the mock redirect (`status=VALID`); the verify RPC is service_role/admin-only so a payment can never legitimately become `paid`; the callback page shows success for any `?status=success&tran_id=x` (status even defaults to `success`), and the callback URL is hardcoded to `/bn`. Fix: implement the server-side IPN endpoint and signature verification; never trust client-reported payment status; remove the mock path from production builds.

### FIND-31 — 95 vulnerable dependencies (6 critical / 58 high)
**High — Confirmed.** `pnpm audit --prod`. Web: **Next.js 14.2.35** carries 3 critical advisories — GHSA-p293-qw3h-jr36 (RCE on Windows hosting), GHSA-2xp9-vwfh-vxw4 (AVIF image-optimizer RCE — **note `next.config.mjs` enables `image/avif`**, FIND-32), GHSA-2464-fhr4-w9xw (SVG image-optimizer RCE); fixes require Next ≥ 15.5.x. Also `postcss`, `zod 3.25.76` (high). The rest are via the mobile toolchain (tar, cross-spawn, xmldom, ws, image-size, …). `apps/styleguide` is clean (0). Fix: plan a Next 15 upgrade (behind a branch; it's a major bump), bump zod/postcss now, and triage the mobile chain.

### FIND-32 — Edge Functions: missing auth, permissive CORS, OTP logged, fake success
**High — Confirmed (code).**
- `supabase/functions/send-sms/index.ts`: no auth check, CORS `*`, **logs the OTP and phone number**, and reports success without actually sending.
- `rescue-alert`: any logged-in user can trigger alerts for any `reportId`. **✅ Fixed (2026-12-25):** the `urgent_report` path now restricts dispatch to the service role, the report's own reporter, or a verified `admin`/`superadmin`/`shelter` reviewer (403, or 404 if the report is unknown).
- `send-reminders`: a failed notify still marks the reminder as done.

Fix: require a verified JWT / service-role secret on each function; lock CORS to the app origin; never log OTPs/PII; only mark work done on confirmed delivery.

### FIND-33 — Build/security hardening gaps in `next.config.mjs`
**Medium — Confirmed.** `eslint.ignoreDuringBuilds: true` (lint never gates builds; eslint not even installed), **no Content-Security-Policy** and no HSTS header (the headers block sets `X-Frame-Options`, `nosniff`, referrer and permissions policy — confirmed via `curl` — but no CSP/HSTS), and `image/avif` is enabled (feeds FIND-31's AVIF RCE). Fix: add a CSP and HSTS; install eslint and stop ignoring it; drop `avif` until Next is patched.

### FIND-34 — Minor correctness / quality
**Low — Confirmed/Suspected.**
- Booking dates use `toISOString()` (UTC) rather than Asia/Dhaka local — off-by-timezone slot display. (Confirmed in `BookingFlow.tsx`.)
- `packages/api/src/admin/index.ts` and `supabase/seed/clinics.sql` reference `profiles.full_name_bn` / `preferred_locale` columns that don't exist → the admin pending-role list and that seed will fail. (Confirmed: `user_roles?select=*,profiles(full_name_bn)` → PostgREST error.)
- `profiles.sms_opt_in` defaults to `true` (opt-out rather than opt-in for SMS).
- Six `SECURITY DEFINER` functions lack `SET search_path` (cancel_booking_reminders, create_online_consultation, initiate_call, end_call, schedule_booking_reminders, request_pet_taxi) — search_path-injection hardening gap.
- ~60 foreign keys have no supporting index (e.g. `bookings.pet_id`, `payments.order_id`, `addresses.user_id`) — performance at scale.
- `docs/ui-api-tasks.md:210` plans `NEXT_PUBLIC_GEMINI_API_KEY`, which would expose a key to browsers (no code uses it yet — flag before it ships).
- **No `storage.objects` RLS policies exist in any migration** → uploads would be denied; the upload feature cannot work as shipped (Suspected — storage not exercised at runtime).

---

## 9. Not tested / limitations (no invented results)

- **Lighthouse / performance profiling / load test:** not run. Docker Desktop was shut down mid-session (the DB containers stopped), and memory on this machine was tight (~850 MB free); I prioritised the security/logic suite over a perf run. Bundle sizes from `next build` are recorded (shared JS ~87.5 kB; most routes 300–333 kB first-load) but no field metrics. **Recommend** a local Lighthouse pass before launch.
- **Edge Functions at runtime:** reviewed by code only (the edge-runtime image is pulled but the functions need the full Supabase stack + secrets to run safely without sending real SMS/email, which the safety rules forbid). Marked Suspected.
- **Storage/uploads:** not exercised (no bucket policies exist to test against).
- **`pg_net`-dependent cron side-effects:** the cron jobs are registered, but I did not let them fire outbound HTTP (would attempt real calls).
- **Browser walkthrough:** done for home, clinics, shop, admin/refunds, provider/payouts at desktop + mobile (375px) widths — layout is clean, no console errors, bottom-nav and hero render well on mobile. It was **against demo mode**, so data-driven flows (real booking success/failure) were validated through the DB/API suite instead of the UI.
- **The live attack suite** ran against a local throwaway DB with the Supabase privilege model; the six most severe findings (FIND-01, 02, 03) were **re-confirmed on the official Supabase Postgres image**. The remaining confirmations are from the throwaway DB, which replicates Supabase default privileges and `auth.uid()`/`current_user` semantics faithfully.

---

## 10. Suggested fix order for Phase 4 (on your approval)

1. **FIND-14** (revoke blanket `anon`/`authenticated` grants) + **FIND-01/02/03/04/05** (fix the `current_user` / NULL-comparison auth idiom across all definer functions) + **FIND-03** view hardening — these are one coherent authorization pass and remove most of the critical exposure.
2. **FIND-06, 07, 08, 09, 12, 13** — RLS policy tightening (trust columns, cross-tenant reads/writes, PII).
3. **FIND-10, 15, 16, 22, 23, 24, 25, 34(col refs)** — broken features (wrong column/relation names); each is a small, targeted fix with a regression test.
4. **FIND-17, 28, 29** — verification/OTP server-side state + brute-force lockout.
5. **FIND-26, 27, 30, 32** — stop fabricating success; server-side authz; real payment/IPN; edge-function auth.
6. **FIND-31, 33** — dependency upgrades + CSP/HSTS/eslint (Next 15 bump on its own branch).
7. **FIND-18, 19, 20, 21, 34(rest)** — medium/low hardening.

Per your brief: one commit per issue, root-cause fixes, no UI redesign, no weakening of tests, re-test each fix, full regression at the end, and the report updated with Fixed / Not fixed (reason) / Needs your action.

> **Cross-ownership note:** these fixes span several `.pranora-member` ownership areas and the repo's `.cursorrules` say not to commit to `main`. I'm on `audit-fixes` as you instructed; I will not touch `main`. Flagging the ownership crossover so you can decide how you want it split for review.

---

*End of report. Awaiting your approval to begin Phase 4.*
