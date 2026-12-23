---
name: pranora-codebase
description: Map of the Pranora monorepo (Next.js web, Expo mobile, Supabase) and the conventions its code follows. Use before planning, writing, reviewing or debugging any Pranora code, when asked where something lives or how a feature works end to end, and before writing a migration, RLS policy, RPC, page, form or translation.
---

# Pranora codebase

Bangla-first pet care platform for Bangladesh: vet discovery and booking, health records, rescue, adoption, pet shop, consultations. Turborepo + pnpm, TypeScript strict.

This file is a map, not the truth. Open the code it points to before relying on a detail. If they disagree, the code wins; fix this file.

## Where things live

| Path | Holds |
|---|---|
| `apps/web/app/[locale]/**` | Next.js 15 App Router pages, `bn` (default) and `en`. `params` is a Promise in server components |
| `apps/web/app/api/**` | Server routes: admin, auth, email, payments, settings, health |
| `apps/web/features/<feature>/` | Feature components, plus sample data for demo mode |
| `apps/web/hooks/` | `useSession`, `useLiveData`, `useMyPets`, `useOnlinePayment`, `useAppSettings` |
| `apps/web/components/` | Shared web components: `AppShell`, `LoadGate`, `SignInNotice`, `ToastProvider` |
| `apps/web/lib/` | `adminAuth` (server guards), `supabase` (browser client), `districts`, `geolocation`, `booking`, `authErrors` |
| `apps/mobile/` | Expo Router app with the same feature names; own UI kit in `components/ui`, theme in `theme/` |
| `packages/api/src/<area>/` | Every Supabase query and RPC call, shared by web and mobile. Each function takes the client first |
| `packages/validation/src/` | Shared Zod schemas and the types inferred from them |
| `packages/types/src/database.types.ts` | Generated database types (`pnpm db:types`) |
| `packages/ui/` | Shared web components and design tokens |
| `packages/i18n/` | `useLocale`, formatters, `locales/{bn,en}/<namespace>.json` |
| `supabase/migrations/` | Schema, RLS, RPCs, triggers. `supabase/tests/` has pgTAP tests |
| `supabase/functions/` | Edge Functions: `rescue-alert`, `send-email`, `send-reminders`, `send-sms` |
| `tests/e2e/` | Flow tests run by `pnpm test` |

Read the relevant doc when the task needs it: `docs/prd.md` (what and why), `docs/app-flow.md` (user flows), `docs/schema.md` (tables, RPC contracts), `docs/design.md` (UI), `docs/rules.md` and `.cursorrules` (rules), `docs/team.md` (who owns which path).

## How a feature is wired

```
page (apps/web/app/[locale]/...)
  -> feature component (apps/web/features/...)
     -> useLiveData(load, { empty, sample }) for reads
        -> packages/api function
           -> table under RLS, or an RPC for anything sensitive
```

To understand a feature, follow that chain, then read the tests for it in `supabase/tests/`.

### Session and demo mode

`useSession()` gives `supabase`, `user`, `profile`, `roles`, and:
- `isLive`: real backend and not the demo account. Sample data may appear only when this is false.
- `needsSignIn`: real backend, nobody signed in. Ask for sign-in; never pretend an action worked.
- `authFetch`: calls `/api/**` with the Supabase bearer token.

Login is Supabase Auth. A user can hold several roles; a role counts only when its `status` is `verified`.

### Loading data

Use `useLiveData` with `<LoadGate state={state}>`, which covers loading, signed out and error. Handle the empty state yourself. Never replace a failed or empty live request with samples.

`apps/web/app/[locale]/rescue/assignments/page.tsx` is a compact example of the whole pattern.

### Server routes

Start with `requireAuth(req)` or `requireAdmin(req)` from `lib/adminAuth.ts` and return early if the result is a `NextResponse`. These use the service-role key, which bypasses RLS, so the route must do its own access checks. Record admin changes with `logAdminAudit`. Never expose that key to browser or mobile code.

## Database

**The newest definition wins.** Functions, policies and triggers are often redefined by later migrations, so the first match is usually out of date. List every definition and read the last file:

```powershell
Select-String -Path supabase/migrations/*.sql -Pattern 'function public\.create_shop_order'
```

For a table's rules, search for `on public.<table>` and look for policies dropped or replaced later, and for `guard_*` triggers.

Helpers to reuse instead of writing new checks:

| Need | Function |
|---|---|
| Role | `has_role`, `is_admin` |
| Booking or branch access | `can_manage_booking`, `can_manage_location` |
| Pet and medical access | `can_view_pet`, `can_treat_pet` |
| Names and contact of other people | `can_see_person`, `can_contact_person` |
| Suspended or blocked accounts | `require_active_account` |

Rules for changes:
- Add a new migration dated after the newest one. Never edit an existing one.
- Name: `YYYYMMDDHHMMSS_<area>_<description>.sql`.
- Every table has RLS. A `SECURITY DEFINER` function needs `set search_path`, an `auth.uid()` check that also rejects null, and execute revoked from `public` and `anon`.
- The database decides prices, totals, payment status and earnings. The browser only displays them.
- PostGIS points are longitude first: `ST_MakePoint(lng, lat)`.
- Add a pgTAP test, and update `docs/schema.md`.

Money path: bookings and orders -> `payments` -> `record_provider_earning` trigger -> `provider_earnings_ledger` -> `provider_payouts`.

## UI

- All text goes through `t('namespace:key')` from `useLocale()`, in both `bn` and `en`. The i18n parity test fails when a key is missing in one.
- Format money, dates, numbers and phones with `@pranora/i18n` formatters.
- Use `@pranora/ui` components and theme classes such as `bg-app-bg`, `text-content-primary`, `border-stroke-medium`. No raw hex and no new colours. Red is only for emergencies and errors.
- Check light and dark themes at 360, 768 and 1440 px. Touch targets are at least 48 px. One `h1` and one `main` per page.

## When another skill disagrees

This file and `.cursorrules` win over the general skills in this folder:

- `frontend-design`: use it for layout, hierarchy and wording. Keep Pranora's colours, fonts and tokens.
- `vercel-react-best-practices`: keep `useLiveData` for reads. Do not add SWR, `better-all` or `lru-cache` just because a rule uses them, and never cache personal data across requests.
- `supabase`: this project writes its migrations by hand, named as described above. Try schema changes only on a local database, never on staging or production.
- `supabase-postgres-best-practices`: follow the existing schema style (UUID keys, helpers in `public` with execute revoked) unless the task is to change it.

## Privacy

Never log or show publicly: phone numbers, addresses, OTPs, medical data, exact rescue locations. The public lost and found board shows only rounded locations.

## Commands

| Command | Does |
|---|---|
| `pnpm dev:web` / `pnpm dev:mobile` | Start one app |
| `pnpm typecheck` | All packages, including mobile |
| `pnpm lint` | Web only |
| `pnpm test` | Flow tests in `tests/e2e`; no database needed |
| `pnpm build` | Production build |
| `supabase db reset`, then `supabase test db` | Apply all migrations and run pgTAP; needs Docker |

CI runs typecheck, lint, test and build, but not pgTAP, so run database tests yourself and say so if you could not.
