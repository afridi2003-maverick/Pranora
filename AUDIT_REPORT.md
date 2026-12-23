# Pranora audit report

**Date:** 23 December 2026 · **Code:** branch `afridi`, commit `2d30889` · **Status:** Phase 4 (fixing) done except for the items listed below. Sections 1 to 8 describe the app **before** the fixes.

## Fix status (23 December 2026)

Everything is on the `afridi` branch. No migration has been run on the real database.

A second audit was fixed on `main` at the same time (FIND-01 to FIND-34, see [`AUDIT_REPORT_ZIHAD.md`](AUDIT_REPORT_ZIHAD.md)). Both sets are merged here.
`20261223130000_reconcile_parallel_fixes.sql` settles the places where they overlapped. From that audit this branch gained a read-only lost and found board
(before, anyone could delete reports through it), private rescuer locations, SMS off by default, a locked `send-sms` function and call room names that cannot be guessed.

Tested on a local copy with dummy data and a fake payment gateway and mail server.

| Status | Issues |
|---|---|
| Fixed | CRIT-1 to CRIT-7, HIGH-1 to HIGH-15, MED-1 to MED-14, MED-16, MED-17, MED-19, MED-20, LOW-1 to LOW-10, UI-1 to UI-8 |
| Fixed, cause not traced | MED-18: no rebuild errors appeared on any page in the last full check |
| Partly fixed | MED-15: 53 new access and payment database tests pass, but 30 older database test files still fail, CI does not run the database tests, and the browser checks are not in the project |
| Not fixed (reason) | Security warnings in the demo mobile app need an Expo upgrade. The Zod warning needs a major version change |

HIGH-3 has not been tried with a real SSLCommerz sandbox account. MED-20 has not been tried with real Supabase storage.
The mobile app still shows sample data only.

### UI results

All 82 pages, checked automatically at 360 px in both themes, before and after:

| Check | Before | After |
|---|---|---|
| Contrast failures, dark theme | 175 on 47 pages | 0 |
| Contrast failures, light theme | 114 on 23 pages | 2, both false alarms (white logo on the home photo) |
| Fields without a name (same in each theme) | 41 | 0 |
| Controls that are too small | 899 | 8 (six are 48 px high but only 31–43 px wide, plus one text link and one 24 px tick box in admin) |
| Pages without a main heading / main area | 13 / 13 | 0 / 0 |

- **Main cause:** many colour classes did not exist in the theme, and theme colours used with opacity produced no style at all. Both are fixed in `tailwind.config.ts` and `globals.css`.
- Blue, purple and teal parts now use the brand greens or neutral colours.
- The 48 px rule applies on touch screens only. Desktop sizes stay about the same.
- Also fixed: boarding and grooming pages had no title, the emergency page's map button was invisible, and the shop showed Bangla numerals in English.
- Text running off the screen or its card was checked on all pages at 360 and 768 px, and at 1440 px in Bangla.
- Not checked: real phones, screen readers, and pop-up windows on every page.
- Before and after pictures: [`audit-evidence/ui-before-after/`](audit-evidence/ui-before-after/).

### Needs your action

1. Apply the new files in `supabase/migrations` to Supabase **before** deploying this code.
2. In Vercel, rename `PUBLIC_SUPABASE_ANON_KEY` to `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and set `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL` and the `SMTP_*` settings.
3. Set `SSLCOMMERZ_STORE_ID` and `SSLCOMMERZ_STORE_PASSWORD` to offer online payment. Until then only cash is offered. `SSLCOMMERZ_IS_SANDBOX=false` is for a live store.
4. Add `/bn/reset-password` and `/en/reset-password` to the allowed redirect addresses in Supabase Auth.
5. Send refunds in the SSLCommerz panel. The app only records them.
6. Remove the sample sitters and trainers that older migrations add, with their phone numbers.
7. Check saved rows with district ids 1 to 8: the old list saved the wrong district (Dhaka became Barguna).
8. Confirm the helpline number +880 9612-772667.

## 1. Summary

**Pranora is not ready for real users or real payments.** The code builds and most pages load, but there are two serious groups of problems:

1. **The database trusts the browser too much.** A signed-in customer can mark their own booking as paid, and anyone can make their own clinic "verified".
2. **The app shows success or made-up data when something fails.** A failed booking says "Booking Request Submitted!". An animal rescue report from a logged-out visitor says "Submitted" but is never sent. Admins see invented people waiting for approval.

| Severity | Count | Meaning |
|---|---|---|
| Critical | 7 | Money, trust or animal safety is at risk now |
| High | 15 | A main feature is broken, or there is a serious security gap |
| Medium | 20 | A feature is partly broken or a protection is weak |
| Low | 10 | Small problems |

Every issue is marked **Confirmed** (I made it happen) or **Suspected** (read in the code or matched by version, not reproduced).

### Fix these first
CRIT-1 to CRIT-6, then HIGH-1 (nobody can add a pet), HIGH-2 (made-up data) and HIGH-3 (online payment).

## 2. How it was tested

- Everything ran on this Mac with dummy data. Production, the real Supabase project, real SMS, email and payments were **not** touched.
- **Database:** all 62 project migrations were loaded into a temporary Postgres (PGlite + PostGIS), and each attack was tried as a real role (logged out, customer, provider, vet, shelter, admin).
- **App:** a production build of commit `2d30889` ran against a small local stand-in for Supabase that uses that same database. The stand-in is not real Supabase. One apparent crash (shop and clinic pages) came from the stand-in, so I fixed the stand-in and left the crash out of this report.
- **Browser:** Chrome driven by Playwright. As a customer, all 82 pages at 360, 768 and 1440 px. Logged out, all pages at 360 px and 11 at 1440 px. Admin pages at 360 and 1440 px. Provider and shelter pages at 360 px only.
- **Evidence** is in [`audit-evidence/`](audit-evidence/).

### Project map
| Item | Found |
|---|---|
| Stack | pnpm + Turborepo; Next.js 14.2.35, React 18, Tailwind 3; Expo 51 mobile app; Supabase (Postgres, PostGIS, Auth, 4 edge functions) |
| Web pages | 82 routes under `/bn` and `/en` |
| API endpoints | `/api/health`, `/api/auth/signup`, `/api/auth/rate-limit`, `/api/email/verification`, `/api/admin/{stats,users,users/[id],content,announcements,audit,settings}` |
| Roles | owner, rescuer, shelter, adoption_lister, vet, provider, admin |
| Database | 60+ tables, all with row-level security on; 62 migrations |
| Main flows | sign up/login by phone code, pets and health, clinic booking, shop, rescue, adoption, provider tools, admin panel |

### Basic checks
| Check | Result |
|---|---|
| Install, type check, production build | Pass |
| Existing tests | Pass, but see MED-15: five of the eight test files import no app code |
| Lint | **Fail** (MED-14) |
| Dependency audit | **Fail:** 6 critical, 58 high, 26 moderate, 5 low, across web and mobile (CRIT-7) |

---

## 3. Critical

### CRIT-1 · Anyone can confirm, cancel, move or mark any booking as paid — Confirmed
- **Where:** `supabase/migrations/20261119180000_cash_payments.sql:31`, `20261119170000_booking_lifecycle.sql:40,50`, `20261119100000_bookings_rpcs.sql:308,553,622`
- **Steps:** While logged out, call `record_cash_payment(<booking id>, 1)`.
- **Expected:** Refused. **Actual:** The booking becomes `paid` and its price becomes 1 taka. The same works for `update_booking_status`, `cancel_booking` and `reschedule_booking`. `create_booking` works logged out too and files the booking under another person's account.
- **Limits:** The first four need the booking's ID. Customers know their own, and every provider or vet can read all of them (HIGH-5).
- **Evidence:** `database-exploits.log`
- **Root cause:** The functions allow `current_user in ('postgres', …)`. Inside a `SECURITY DEFINER` function `current_user` is always the function's owner, `postgres`, so the check always passes.
- **Fix:** Remove that condition, check that the caller owns the booking or runs that clinic, and remove execute rights from logged-out users.

### CRIT-2 · Customers can write their own "paid" payments, orders and bookings — Confirmed
- **Where:** `20261122000000_payments_sslcommerz.sql:68`, `20261121120000_shop_initial.sql:148,194`, `20261116193000_bookings_initial.sql:231,239`
- **Steps:** As a customer, insert a payment with `status='paid', amount=50000`; insert an order with `total=1, payment_status='paid'`; or update your booking to `price=1, payment_status='paid', status='completed'`.
- **Expected:** Refused. **Actual:** All accepted.
- **Evidence:** `database-exploits.log`
- **Root cause:** The policies check who owns the row, not which columns are being set.
- **Fix:** Remove direct insert/update for these tables and allow changes only through checked server functions.

### CRIT-3 · Anyone can make their own clinic "Verified" — Confirmed
- **Where:** `20261118010000_providers_clinics.sql:190,194`
- **Steps:** As a customer, insert a provider with `verification='verified', is_government=true`, or update your own to `verified` with a 5.0 rating and 999 reviews.
- **Expected:** Only an admin can verify. **Actual:** Accepted, and it becomes publicly readable.
- **Impact:** Fake vets and fake government hospitals.
- **Fix:** Add a database trigger that blocks non-admins from changing verification, rating and government fields.

### CRIT-4 · Urgent rescue reports always fail — Confirmed
- **Where:** `20261119030000_rescue_urgent_alert_escalation.sql:168`
- **Steps:** Sign in, open `/en/rescue/report`, choose **Critical** or **High**, fill in the form and submit.
- **Expected:** Saved, and shelters alerted. **Actual:** "Failed to submit animal report". Low and Medium save normally.
- **Evidence:** `y-critical.png`, `database-exploits.log`
- **Root cause:** The alert function reads `providers.verified`, a column that does not exist (the real one is `verification`), which cancels the whole save. A second problem sits behind it: `notify()` refuses calls made on behalf of ordinary users.
- **Fix:** Correct the column, let the trigger create notifications safely, and never let a failed alert cancel the report.

### CRIT-5 · Logged-out rescue reports say "Submitted" but are thrown away — Confirmed
- **Where:** `apps/web/app/[locale]/rescue/report/page.tsx:87-97`
- **Steps:** Log out, submit a Critical report.
- **Expected:** Saved, or a clear request to sign in. **Actual:** "Report Submitted Successfully. Our verified responder network and local shelters have been notified", with an invented ID. **No request is sent at all.**
- **Evidence:** `z-rescue-loggedout.png`
- **Fix:** Use demo mode only when no backend is configured. Otherwise save the report or ask the person to sign in.

### CRIT-6 · Failed bookings are shown as successful — Confirmed
- **Where:** `apps/web/features/booking/BookingFlow.tsx:281-294`
- **Steps:** Book a slot while the server answers "Selected slot is no longer available" (I forced this answer).
- **Expected:** An error and a chance to pick another slot. **Actual:** "✓ Booking Request Submitted!" with an invented code such as `PRN-I6MQGC`.
- **Impact:** People travel to a clinic that has no booking.
- **Evidence:** `x-book-server-error.png`
- **Root cause:** The `catch` block invents a booking for every error.
- **Fix:** Show the real error and stop.

### CRIT-7 · The Next.js version has known critical security holes — Suspected
- **Where:** `apps/web/package.json` (`next` 14.2.35)
- **Evidence:** `pnpm audit` reports critical remote-code-execution advisories, including one for image optimisation with AVIF, which `next.config.mjs` turns on. I matched versions only and did not try to exploit it. Vercel's own image service may reduce the risk.
- **Fix:** Upgrade to a patched release (15.5.28 or later, per the audit output). This is a major version change and needs a full re-test. Turning AVIF off is a possible short-term step.

---

## 4. High

### HIGH-1 · Nobody can add a pet — Confirmed
- **Where:** `packages/api/src/pets/index.ts:125-139`
- **Steps:** `/en/pets` → Add Pet → enter a name → Save.
- **Expected:** Pet saved. **Actual:** `new row violates row-level security policy for table "pets"`.
- **Evidence:** `y-pet.png`
- **Root cause:** The request never includes `owner_id`. **Fix:** Send the signed-in user's ID, or set it by default in the database.

### HIGH-2 · Made-up data is shown to real users as if it were real — Confirmed
Shown to signed-in users with a working backend, whenever the real list is empty or fails to load:

| Page | What appears | Where |
|---|---|---|
| Admin → Verifications | Invented applicants ("Kamal Hossain") with Approve buttons | `admin/verifications/page.tsx:379-393` |
| Admin → Payouts, Refunds, Moderation | Invented requests, including "Execute & Disburse" | `packages/api/src/payments/payouts.ts`, `refunds.ts`, `admin/moderation/page.tsx:133` |
| Provider → Payouts | ৳45,000 revenue and ৳10,500 balance for a clinic with none | `payouts.ts` |
| Provider → Bookings, Dashboard | Invented patients | `ProviderBookings.tsx:177`, `ProviderDashboard.tsx:124-128` |
| Invoice, any ID | An official receipt marked **PAID** | `payments/invoices.ts:57` |
| Shop, notifications, medical, shelter, adoption review | Sample rows | matching page files |

- **Evidence:** `x-admin-verif-approve.png`, `x-payouts.png`, `x-invoice.png`, `x-prov-dash.png`
- **Fix:** Use sample data only when no backend is configured. Otherwise show an empty or error message.

### HIGH-3 · Online payment cannot work — Confirmed
- **Where:** `BookingFlow.tsx:299`, `BookTrainingModal.tsx:96`, `packages/api/src/payments/index.ts`
- **Steps:** Book and pay with bKash. **Expected:** The payment page opens. **Actual:** It goes straight to "Payment Failed", always in Bangla, while the unpaid booking stays saved.
- **Evidence:** `x-book-bkash.png`
- **Root cause:** Checkout is called with no database connection (`null`), so it invents a transaction. The server page SSLCommerz should call (`/api/payments/ipn`) does not exist. Nothing ever records provider earnings.
- **Good news:** A forged "success" link is correctly refused.
- **Fix:** Build the payment start and confirmation on the server. Until then, hide online payment and offer cash only.

### HIGH-4 · An unapproved admin request can rewrite all articles — Confirmed
- **Where:** `20261120000000_content_articles.sql:44`
- **Steps:** A customer requests the admin role (still pending), then updates `articles`. **Expected:** Refused. **Actual:** All 4 articles changed and a new one published.
- **Root cause:** The policy checks the role but not that it is `verified`. **Fix:** Use the existing `is_admin()` check.

### HIGH-5 · Any provider or vet can read and change every clinic's bookings and schedule — Confirmed
- **Where:** `20261116193000_bookings_initial.sql:186,206,221,239`; `20261120000100_vet_schedule_rpc.sql:10,171`
- **Actual:** A pet shop owner read another clinic's booking, set its price to 99,999 and erased that clinic's weekly schedule. A logged-out visitor deleted a clinic's holiday closure (needs its ID).
- **Fix:** Check that the caller owns that clinic location.

### HIGH-6 · Admin content approval is broken — Confirmed
- **Where:** `apps/web/app/api/admin/content/route.ts:4-9,70-78`
- **Actual:** "Rescue Reports" gives error 500 (`rescue_reports` does not exist) and approving a provider gives error 500 (`verified` does not exist). Adoption approval writes `published`, which is not an allowed status. The dashboard hides the same error and shows 0 open rescues.
- **Evidence:** `api-tests.log`
- **Fix:** Use the real table, column and status names, and accept only known actions.

### HIGH-7 · The admin verification list never loads — Confirmed
- **Where:** `packages/api/src/admin/index.ts:155`
- **Actual:** Error 400 because `profiles.full_name_bn` does not exist, so admins see the invented people from HIGH-2.
- **Fix:** Remove that column from the query.

### HIGH-8 · Email codes can be guessed, and the sender can be used for spam — Confirmed
- **Where:** `apps/web/app/api/email/verification/route.ts`
- **Actual:** With a local mail catcher, 15 emails went to one address in a row with no waiting. 3,000 wrong codes were accepted for checking in 0.8 seconds, always showing "4 attempts remaining".
- **Root cause:** The wait time and attempt count live only in a browser cookie, which can be dropped or replayed.
- **Fix:** Keep both in the database, and require sign-in.

### HIGH-9 · Login and sign-up limits are easy to avoid — Confirmed
- **Where:** `apps/web/lib/adminAuth.ts:18-55`, `apps/web/app/api/auth/*`
- **Actual:** Faking the `X-Forwarded-For` header gave 20 of 20 requests through. Sign-up has no limit (60 of 60 answered). The limiter is a separate call that an attacker can simply skip.
- **Fix:** Enforce limits on the server in shared storage, and turn on Supabase's own limits. Vercel may overwrite the faked header; I did not test that.

### HIGH-10 · Blocked users can keep using the app — Confirmed
- **Where:** `20261221223000_admin_panel_rbac_settings.sql:30`
- **Actual:** A blocked user could still place an order and set `is_blocked` back to false. An existing login keeps working until it expires.
- **Fix:** Protect `is_blocked`, and check account status in the policies and functions.

### HIGH-11 · Cancelling a paid order starts no refund — Confirmed
- **Where:** `20261121120000_shop_initial.sql:416`
- **Actual:** After cancelling, the order is `cancelled` but still `paid`, with refund `none`. A payment arriving after cancellation is also accepted.
- **Evidence:** `orders-payments.log`
- **Fix:** Create a refund request on cancellation, and flag late payments for refund.

### HIGH-12 · Booking pages show code words instead of text, and no date — Confirmed
- **Where:** `MyBookings.tsx` (22 places), `ProviderBookings.tsx` (40 places)
- **Actual:** Users see `booking.myBookings` and `booking.status.pending`. The appointment date shows "—".
- **Evidence:** `bookings.png`, `360-bookings.png`, `360-provider_bookings.png`
- **Root cause:** Text keys need `booking:myBookings`, not `booking.myBookings`. The database sends `starts_at` but the page reads `startsAt`.
- **Fix:** Correct the keys and convert the field names.

### HIGH-13 · Internal functions are open to logged-out visitors — Confirmed
- **Actual:** These ran without signing in: `generate_vaccine_schedule` (adds rows to any pet), `register_pet_ownership`, `link_pet_rescue_case`, `alert_nearby_users_for_lost_found` (mass alerts, any radius), `escalate_unreviewed_rescue_reports`, `process_due_adoption_followups`, `trigger_send_reminders`, `check_signup_duplicates`.
- **Fix:** Remove public execute rights and add ownership checks.

### HIGH-14 · The admin account cannot sign in — Confirmed in the login page; seed script by reading
- **Where:** `apps/web/app/[locale]/(auth)/login/page.tsx`, `supabase/seed/seed-admin.mjs`
- **Actual:** The seed script makes an admin with email and password, but login offers only a phone code. "Reset Password" also sends an email link for a password nobody can use.
- **Fix:** Add email/password login, or give the admin a phone number.

### HIGH-15 · Prices for other services come from the browser — Confirmed for taxi and online vet
- **Where:** `20261126020000_online_consultations.sql:45`, `20261126030000_pet_taxi.sql`
- **Actual:** A 500 taka vet consultation was created for 1 taka. A taxi ride was saved as fare 0 and already `paid`. Pet sitting and training use the same design (Suspected).
- **Fix:** Work out prices in the database.

---

## 5. Medium

| ID | Problem | Status | Where | Fix |
|---|---|---|---|---|
| MED-1 | Bookings are accepted in the past, at 3 am, with serial number −5, or for someone else's pet. Today's past slots are offered as free. | Confirmed | `20261119100000_bookings_rpcs.sql:84,272` | Check time, opening hours, serial and pet owner |
| MED-2 | A buyer can set the shop delivery fee to 0. | Confirmed | `20261220103200_fix_shop_order_code_entropy.sql:5` | Set the fee in the database |
| MED-3 | Smart adoption matching always fails (`smallint` returned where `integer` is declared). | Confirmed | `20261220103600_cleanup_adoption_match_sql.sql:5` | Cast the column |
| MED-4 | Medical records never load (`vets.name_en` does not exist). | Confirmed | `packages/api/src/health/index.ts:268,288` | Use `full_name_en` / `full_name_bn` |
| MED-5 | Service categories never load (`display_order` should be `sort_order`). | Confirmed | `packages/api/src/services/index.ts:46` | Rename |
| MED-6 | Pet taxi booking always fails because a sample pet ID is written into the code. | Confirmed | `features/services/PetTaxiBooking.tsx:65` | Let the user choose a pet |
| MED-7 | The rescue form rejects `01712345678` and shows `rescue:validation.invalid_phone`. | Confirmed | `packages/validation/src/rescue.ts:64`, `AnimalReportForm.tsx:431` | Accept local numbers and translate the message |
| MED-8 | Maintenance mode and feature switches do nothing. | Confirmed (maintenance); by reading (switches) | `api/admin/settings/route.ts` | Read the settings in the app |
| MED-9 | Shelters cannot merge duplicate reports (permission error). | Confirmed | `20261119100100_rescue_duplicate_detection_merge.sql:80` | Fix `notify` rights, add a role check |
| MED-10 | A shop owner can change an order's total or mark it paid. Cancelling by direct edit does not return stock. | Confirmed | `20261220100700_fix_orders_update_rls.sql:9` | Limit what the shop can edit |
| MED-11 | Any vet can add a medical record to any pet. Any signed-in user can list all pets with owner ID and microchip number. | Confirmed | `20261117001900_pets_health.sql:98,436` | Limit to pets with a booking; hide private fields |
| MED-12 | Bad admin input gives error 500: `page=abc`, `type=toString`, a `null` body, numbers as titles. A 3 MB announcement was sent to every user. | Confirmed | `api/admin/*` | Validate all input and set length limits |
| MED-13 | Admin can't grant `provider`; `groomer` and similar give error 500. Changing an unknown user says success. The role filter only filters the current page (last point: by reading). | Confirmed | `api/admin/users/route.ts`, `users/[id]/route.ts` | Use the real role list; filter in the query |
| MED-14 | Lint does not run (ESLint missing), and the build is set to skip it. | Confirmed | `apps/web/next.config.mjs` | Add ESLint and its settings |
| MED-15 | Five of the eight "end-to-end" test files import no app code. `booking-lifecycle`, for example, only changes values in memory and checks them, so these bugs pass. The 44 database tests are not run in CI. | Confirmed | `tests/e2e/`, `.github/workflows/ci.yml` | Add real database and browser tests |
| MED-16 | Sign-up reveals whether a phone or email is registered. | Confirmed | `api/auth/signup/route.ts` | Limit requests; use a general message |
| MED-17 | No Content-Security-Policy header. | Confirmed locally | `apps/web/next.config.mjs` | Add one |
| MED-18 | Page rebuild errors (React 418/423/425) on lost-and-found, rescue assignments and adoption handover. | Confirmed; cause Suspected (dates formatted differently on server and browser) | `LostFoundCard.tsx:23` | Use a fixed time zone and locale |
| MED-19 | `supabase/seed/clinics.sql` fails (`profiles.full_name_bn` does not exist). | Confirmed | `supabase/seed/clinics.sql` | Update the seed |
| MED-20 | No migration creates photo storage or its rules, and photos are read into the page as text data, so uploads may fail or be very large. | Suspected | `AnimalReportForm.tsx:128`, `CreateAdoptionListingForm.tsx:102` | Add storage buckets, rules and size limits |

## 6. Low

| ID | Problem | Status |
|---|---|---|
| LOW-1 | `/api/health` is a saved copy from build time, so it says "healthy" even if the app or database is down. | Confirmed |
| LOW-2 | Database error text is shown to users and API callers. | Confirmed |
| LOW-3 | `/api/email/verification` shows the sender's email address to anyone. | Confirmed |
| LOW-4 | Sending the same order request twice creates two orders. (A fast double-click in the browser made only one.) | Confirmed |
| LOW-5 | Users can change their phone and email, and set `email_verified` themselves. | Confirmed |
| LOW-6 | After login everyone goes to Pets, not the page they wanted. | Confirmed |
| LOW-7 | 62 database links have no index. Not slow today; it may matter with more data. | Confirmed |
| LOW-8 | `.env.example` turns demo login on by default. | Confirmed |
| LOW-9 | If saving an audit log entry fails, nobody is told. | Suspected |
| LOW-10 | Six functions have no fixed `search_path`. | Confirmed by reading |

---

## 7. UI bugs

| ID | Severity | Problem | Evidence | Fix |
|---|---|---|---|---|
| UI-1 | High | **Dark mode is unreadable in places.** Privacy and Terms headings are white on white. Headings on provider dashboard, prescription, schedule and adoption review are dark on dark. Boarding and livestock cards lose their titles. Selected filters are pale green on pale green (contrast 1.12; the minimum is 4.5). | `z-privacy.png`, `360-adoption_review.png`, `360-provider_dashboard.png`, `360-services_boarding.png`, `axe-dark.txt` | Replace fixed colours such as `bg-white` (`privacy/page.tsx:22`, `terms/page.tsx:22`) with theme colours |
| UI-2 | Medium | Contrast failures: dark theme 96 places on 20 of 27 pages, light theme 62 on 14. Includes the "Reserved" badge (2.14) and rating stars. Some light results over photos may be false alarms. | `axe-dark.txt`, `axe-light.txt` | Adjust colour tokens within the brand greens |
| UI-3 | Medium | Many fields have no linked label, e.g. 13 pages with an unnamed drop-down, adoption create/apply, clinic suggestion, pet taxi. | `axe-dark.txt`, `axe-light.txt` | Connect labels |
| UI-4 | Medium | Small tap targets at 360 px: SOS 69×28, menu 36×36, home shortcuts 30 high. The project rule is 48. | crawl data | Enlarge |
| UI-5 | Medium | At 360 px the booking buttons and payment text run off their cards. | `360-bookings.png`, `360-provider_bookings.png` | Mostly solved by HIGH-12; allow wrapping |
| UI-6 | Low | Bangla text on English pages (payout captions, sample names, map area). | `x-payouts.png` | Move text into translations |
| UI-7 | Low | Internal codes shown to users: "(APT-3)", "SVC-GRM", "MAP-11", "RSC-10". | `360-bookings.png` | Remove |
| UI-8 | Low | 13 pages have no main heading and 12 no main landmark. | crawl data | Add |

**Worked well:** no page scrolled sideways at any of the three widths, no broken images, and all 14 keyboard stops checked on the shop page showed a visible focus outline.

### Optional design suggestions (not bugs)
1. Use one dark background; pages currently mix green-black, pure black and navy.
2. Use one icon set instead of many emoji.
3. Hide "Verify Email" until someone needs it.
4. Show a short "sign in to save" note before long forms.

---

## 8. Performance

Lighthouse, phone simulation, on this Mac:

| Page | Performance | Accessibility | Best practices | SEO | Main content shown |
|---|---|---|---|---|---|
| Home | 91 | 96 | 81 | 100 | 3.3 s |
| Shop | 89 | 93 | 81 | 100 | 3.6 s |
| Clinics | 92 | 96 | 81 | 100 | 3.2 s |

- **Light load test** (20 users, 5 seconds each): home 470 requests/s, shop 1,037/s, no errors. This shows page serving on this Mac only, not Vercel or Supabase capacity.
- **Database** with 20,000–30,000 rows per main table: most queries took under 65 ms. Counting all bookings took 266 ms.
- **Possible savings:** about 84 KB of unused JavaScript; several pages load about 330 KB of JavaScript; `hero-pet.jpg` is 351 KB. The shop loads up to 1,000 products at once.

## 9. Checks that passed

- All 11 admin calls refused logged-out (401), fake-token (401) and normal-user (403) requests.
- SQL injection attempts in admin search and sign-up did nothing.
- A name containing `<script>` was shown as plain text.
- Other websites are not given access to the API, and admin calls use a token rather than a cookie, which protects against CSRF.
- The shop refused negative quantities, over-stock orders and split-line tricks. Product prices come from the database.
- Users could not read other people's profiles, orders or payments, or give themselves a verified role.
- A second booking for the same slot through the normal function was refused. (A direct insert gets around it; see CRIT-2.)
- No secret keys were found in the tracked files or git history with the patterns I searched.

## 10. Not tested

- The real Supabase project: whether it matches these migrations, its login limits and its settings.
- Real SMS codes, Gmail delivery, SSLCommerz, refunds and payouts.
- Photo uploads to real storage, and the four edge functions (read only in part; Deno is not installed).
- The **mobile app**, beyond type checking and the dependency audit.
- Live video/audio calls, push notifications, AI assistant answers and scheduled jobs.
- The 44 database test files (they need Docker or Postgres).
- True simultaneous booking or stock races: the test database handles one request at a time.
- Browsers other than Chrome, real phones and screen readers. The Bangla pages were not crawled separately.
- Provider and shelter pages at 768 and 1440 px.
- Vercel production behaviour.

## 11. Proposed fix order (after approval)

1. **Database security:** CRIT-1, 2, 3 and HIGH-4, 5, 10, 13, 15, as new migrations.
2. **False success and made-up data:** CRIT-5, CRIT-6, HIGH-2.
3. **Broken main features:** CRIT-4, HIGH-1, 6, 7, 12, 14.
4. **Payment, email and limits:** HIGH-3, 8, 9, 11.
5. **Next.js upgrade:** CRIT-7, on its own because it touches everything.
6. Medium and UI issues, then Low.

Each issue gets one commit on `afridi`, authored by `afridi2003-maverick`, with a re-test.

**Needs your action:** applying new migrations to the real Supabase project, SSLCommerz account details, and setting a separate `EMAIL_VERIFICATION_SECRET` in Vercel.
