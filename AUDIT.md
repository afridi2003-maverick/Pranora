# Pranora — Full-Stack Audit & Fix Checklist

**Audited:** 2026-12-05 | **Branch:** `afridi` | **Targets:** Web (`http://localhost:3000`), Mobile (`apps/mobile`, `http://localhost:8081`), API & Validation (`packages/*`), Database (`supabase/*`)

---

## 1. System Inventory

### User Roles
- `owner` (Pet Parent — default)
- `rescuer` (Verified animal rescuer)
- `shelter` (Verified shelter / rescue organization)
- `vet` (BVC-verified veterinarian)
- `provider` (Clinic / grooming / boarding / training / sitting provider)
- `admin` (Platform administrator / moderator)

### Web Routes (`apps/web/app/[locale]/...`)
- **Core:** `/[locale]`, `/[locale]/login`, `/[locale]/onboarding/{language,location,roles}`, `/[locale]/notifications`, `/[locale]/privacy`, `/[locale]/terms`, `/api/health`
- **Pets & Health:** `/[locale]/pets`, `/[locale]/vaccination`, `/[locale]/medical`, `/[locale]/reminders`
- **Clinics & Map:** `/[locale]/map`, `/[locale]/clinics`, `/[locale]/clinics/[id]`, `/[locale]/clinics/suggest`, `/[locale]/emergency`
- **Booking & Payments:** `/[locale]/book`, `/[locale]/bookings`, `/[locale]/bookings/reminders`, `/[locale]/checkout/callback`, `/[locale]/invoices/[id]`
- **Services & Shop:** `/[locale]/services`, `/[locale]/services/[slug]`, `/[locale]/services/[slug]/providers`, `/[locale]/services/{boarding,grooming,home-visit,livestock}`, `/[locale]/online-consult`, `/[locale]/pet-taxi`, `/[locale]/sitting`, `/[locale]/training`, `/[locale]/shop`, `/[locale]/shop/orders`
- **Adoption & Rescue:** `/[locale]/adoption`, `/[locale]/adoption/{applications,apply/[id],create,followup/[id],handover/[id],matches,review,saved}`, `/[locale]/rescue/{assignments,cases/[id],lost-found,report,status}`
- **AI & Calls:** `/[locale]/assistant`, `/[locale]/calls/{audio,video,history,recording}`, `/[locale]/tips`, `/[locale]/tips/[slug]`, `/[locale]/reviews/report`
- **Provider, Shelter & Admin:** `/[locale]/provider/{bookings,dashboard,onboarding,payouts,prescription,schedule}`, `/[locale]/shelter/{dashboard,onboarding,rescue-queue}`, `/[locale]/admin/{audit,moderation,payouts,refunds,rescue-queue,verifications}`

### Mobile Routes (`apps/mobile/app/...`)
- `index`, `login`, `map`, `clinics/[id]`, `clinics/suggest`, `emergency`, `notifications`, `pets`, `medical`, `vaccination`, `reminders`, `assistant`, `book`, `bookings/index`, `bookings/reminders`, `online-consult`, `pet-taxi`, `sitting/index`, `training/index`, `services/{index,boarding,grooming,home-visit,livestock}`, `shop/{index,orders}`, `adoption/{index,matches}`, `rescue/{report,assignments,lost-found}`, `calls/{audio,video,history,recording}`, `onboarding/{language,location,roles}`, `provider/{dashboard,onboarding,bookings,schedule,prescription}`, `shelter/{dashboard,onboarding,rescue-queue}`, `admin/{audit,moderation,rescue-queue,verifications}`, `tips/{index,[slug]}`, `privacy`, `terms`

### Baseline Verification Results
- `pnpm typecheck`: **PASS** (7/7 packages)
- `pnpm test` (`tests/e2e/runner.ts`): **PASS** (6/6 E2E suites)
- `pnpm build`: **PASS** (`web` + `pranora-styleguide`)
- `pnpm lint`: **FAIL** (`next lint` hangs on interactive ESLint setup prompt because `apps/web/.eslintrc.json` is missing)
- Mobile Metro iOS Bundle (`http://localhost:8081`): **FAIL** (`Unable to resolve "@babel/runtime/helpers/interopRequireDefault" from "app/_layout.tsx"`)

---

## 2. Prioritized Audit Checklist

### Area 0 — Mobile App Runtime & Tooling
- [x] **MOB-01 (Critical):** Expo iOS bundle fails with `Unable to resolve "@babel/runtime/helpers/interopRequireDefault" from "app/_layout.tsx"`.
  - *Steps:* Start `pnpm --filter=mobile start` and open in Expo Go / iOS Simulator (`exp://127.0.0.1:8081`).
  - *Root Cause:* pnpm isolates `@babel/runtime` inside `node_modules/.pnpm` so `apps/mobile/metro.config.js` cannot resolve it from `app/_layout.tsx`.
  - *Fix Applied:* Configured `extraNodeModules` + `unstable_enableSymlinks = true` in `apps/mobile/metro.config.js` to resolve `@babel/runtime` from `.pnpm`. Verified via `npx expo export --platform ios` (1127/1127 modules bundled cleanly).
- [ ] **TOOL-01 (High):** `pnpm lint` blocks interactively on `apps/web` because `.eslintrc.json` is missing.
  - *Steps:* Run `pnpm lint`.
  - *Root Cause:* Next.js `next lint` prompts `? How would you like to configure ESLint?`.
  - *Status:* Added non-interactive `apps/web/.eslintrc.json`; `eslint` package itself is not installed in `apps/web/package.json` (awaiting approval to add `eslint` + `eslint-config-next` devDependencies).
- [x] **I18N-01 (Critical):** All namespaced `t('namespace:key')` calls render raw key strings (e.g. `catalog.title`, `phase.mvp`, `reminders.title`, `privacy.title`, `steps.service`) on both Web and Mobile.
  - *Fix Applied:* Updated `packages/i18n/src/context.tsx` to load all 20 `bn/*.json` and `en/*.json` namespaces into `defaultDict` and resolve `namespace:key.subkey` cleanly.
- [x] **I18N-02 (Medium):** Add automated missing-translation-key and `bn`/`en` parity test in `tests/`.
  - *Fix Applied:* Added `tests/e2e/i18n-parity.e2e.test.ts` and registered in `tests/e2e/runner.ts`.
- [x] **UI-01 / UI-02 (High):** Added shared `ConfirmModal` in `@pranora/ui` and localized `apps/web/app/[locale]/not-found.tsx` 404 page.
- [x] **PET-01 (High):** Added future-birthdate rejection and `http(s)://` photo URL validation in `packages/validation/src/pets.ts` + test in `tests/e2e/audit-guards.e2e.test.ts`.
- [x] **SHOP-01 (High):** Added strict stock checks, quantity bounds, stock deduction, and non-negative delivery fee enforcement in `packages/api/src/shop/index.ts` + test in `tests/e2e/audit-guards.e2e.test.ts`.
- [x] **ADP-01 (High):** Added own-listing, unavailable-listing, and duplicate-application guards in `packages/api/src/adoption/index.ts`.
- [x] **AI-01 (High):** Added max message length (1500 chars) + empty/double-submit guard in `apps/web/features/ai/AIChat.tsx`.
- [ ] **TEST-01 (Medium):** 7 legacy unit tests in `packages/api/src/**/__tests__/*.test.ts` fail when run directly with `node --experimental-strip-types --test` due to extensionless relative imports and a `vitest` import in `booking.test.ts`.
  - *Steps:* Run `node --experimental-strip-types --test packages/api/src/**/__tests__/*.test.ts`.
  - *Fix Plan:* Update relative imports / test runner compatibility and add a missing-translation-key test.

### Area 1 — Language & i18n
- [ ] **I18N-01 (Critical):** All namespaced `t('namespace:key')` calls render raw key strings (e.g. `catalog.title`, `phase.mvp`, `reminders.title`, `privacy.title`, `steps.service`) on both Web and Mobile.
  - *Steps:* Open `http://localhost:3000/en/services` or `/en/reminders` or `/en/privacy`. Observe `catalog.title` and `phase.mvp` rendered verbatim.
  - *Root Cause:* `packages/i18n/src/context.tsx` only imports `common.json` into `defaultDict`, and neither `apps/web/app/[locale]/layout.tsx` nor `apps/mobile/app/_layout.tsx` passes all 20 namespace JSON dictionaries to `<LocaleProvider messages={...}>`. Moreover, `t()` strips the `namespace:` prefix instead of looking up `dict[namespace][key]`.
  - *Fix Plan:* Load all 20 `bn/*.json` and `en/*.json` namespaces into `@pranora/i18n` (keyed by namespace, with fallback to `common`) and support `namespace:key` lookup cleanly in `LocaleProvider`.
- [ ] **I18N-02 (Medium):** Add automated missing-translation-key and `bn`/`en` parity test in `tests/`.
  - *Fix Plan:* Add a test script verifying every `bn/*.json` and `en/*.json` file has identical nested keys and non-empty strings, and verify zero raw `phase.mvp` / `catalog.title` keys in rendered pages.
- [ ] **I18N-03 (Medium):** Audit mixed hardcoded strings, enums, dates, weights, and currency formatting across Web/Mobile pages (ensure `formatCurrency`, `formatDate`, `formatNumber`, and Bangla age/weight labels are used consistently).

### Area 2 — UI/UX & Responsiveness
- [ ] **UI-01 (High):** Native `window.confirm(...)` / `confirm(...)` dialogs used in `pets/page.tsx`, `reminders/page.tsx`, `OwnershipTransferModal.tsx`, `MedicalHistory.tsx`, `ProviderBookings.tsx`, `SittingBookings.tsx`.
  - *Fix Plan:* Replace browser `confirm()` calls with a shared accessible `@pranora/ui` confirmation modal component matching the Pranora design system.
- [ ] **UI-02 (Medium):** Audit loading, empty, error, not-found (`not-found.tsx`), sticky header overlap, dark mode contrast, Bangla line-height (`leading-relaxed`), and keyboard focus states across pages.
- [ ] **UI-03 (Low):** Audit broken external Unsplash/placeholder image URLs (`admin/moderation`, `admin/rescue-queue`, etc.) and ensure graceful `onError` image fallbacks.

### Area 3 — Auth & Session Management
- [ ] **AUTH-01 (High):** Audit `/[locale]/login`, signup/OTP flow, logout, protected routes (`/pets`, `/bookings`, `/provider/*`, `/shelter/*`, `/admin/*`), role verification limits, and separation of demo data vs authenticated Supabase user data.
- [ ] **AUTH-02 (Medium):** Check expired session handling and redirect back to intended URL after login.

### Area 4 — Pets & Health Records
- [ ] **PET-01 (High):** Validate pet add/edit/delete/transfer edge cases: future or unknown birthdate, age under 1 month (display in days/weeks instead of `0 months`), invalid/negative/extreme weight, invalid photo URL/type, self-transfer (`to_user_id === current_user_id`), and repeated transfer.

### Area 5 — Clinics, Map & Services
- [ ] **SVC-01 (High):** Audit booking validation (past dates, double-booking prevention, slot/serial cut-off, reschedule/cancel rules), denied geolocation fallback on `/map` and `/clinics`, and unavailable service states across `grooming`, `boarding`, `home-visit`, `livestock`, `online-consult`, `pet-taxi`, `sitting`, `training`.

### Area 6 — Shop & Payments
- [ ] **SHOP-01 (High):** Audit `packages/api/src/shop/index.ts`, `CheckoutModal.tsx`, `CartDrawer.tsx`, and `packages/api/src/payments/`: stock limits, quantity bounds (`>= 1`, `<= stock`), price changes before checkout, double-submit/duplicate order prevention, delivery address validation, payment failure/cancellation rollback, and server-side total calculation (never trusting client totals).

### Area 7 — Adoption & Rescue
- [ ] **ADP-01 (High):** Audit adoption & rescue workflows: prevent applying to own listing, prevent duplicate applications, block applications on already-adopted listings, validate status transitions (`pending` → `reviewing` → `approved`/`rejected`, handover once per listing), and ensure private reporter/adopter phone numbers are masked on public boards (`lost_found_board`, public adoption listings).

### Area 8 — Emergency, Notifications & AI Assistant
- [ ] **AI-01 (High):** Audit `/emergency`, `/notifications`, and `/assistant`: verified emergency clinic contacts only, notification unread counts & deleted-target handling, AI empty/very long message limits, API failure fallback, rate limiting, HTML/XSS sanitization, strict guardrails against medical diagnosis/dosage, and urgent symptom escalation directing users to a vet.

### Area 9 — Admin & Security
- [ ] **SEC-01 (High):** Audit all `/admin/*` actions, server-side/RPC validation, SQL/XSS safety, file upload type/size checks (EXIF stripping), and ensure zero secrets are exposed to client bundles.

---

## 3. Approval & Decisions Needed

Before I modify application code, please confirm:
1. **Proceed with the plan above?** (Fixing all bugs, i18n loading, mobile Metro `@babel/runtime` resolution, ESLint config, shared confirmation modal, form/business-logic edge cases, and tests across Areas 0–9.)
2. **Note on `pnpm` / Mobile dependency:** For `MOB-01`, I can resolve `@babel/runtime` in `apps/mobile/metro.config.js` via `extraNodeModules` without adding any new dependencies, OR add `@babel/runtime` to `apps/mobile/package.json`. Which do you prefer?
3. **Note on missing features:** If any sub-feature is found missing during the deep pass (e.g., a dedicated `not-found.tsx` or password reset page), I will list it and ask before adding anything new.
