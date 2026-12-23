---
name: pranora-codebase
description: Map of the Pranora codebase and the rules that keep changes safe in it. Use before exploring, explaining, planning, changing, reviewing or debugging anything in this repository - web pages, mobile app, packages, Supabase migrations and RLS, translations, roles and dashboards, payments, or tests - and when asked where something lives or how a feature works.
---

# Pranora codebase

Pet care platform for Bangladesh: adoption, rescue, vet booking, shop. Bangla first, English second.
pnpm + Turborepo, TypeScript strict. Web is Next.js App Router, mobile is Expo, backend is Supabase.

This map can go out of date. Check a path or function exists before relying on it, and fix this file when it is wrong.

## Where things live

| Need | Place |
|---|---|
| Web pages | `apps/web/app/[locale]/**/page.tsx`, thin wrappers around a feature |
| Web feature UI | `apps/web/features/<feature>/` |
| Shared web parts | `apps/web/components/`, `apps/web/hooks/`, `apps/web/lib/` |
| Server routes | `apps/web/app/api/{admin,auth,email,payments,settings}/` |
| Mobile | `apps/mobile/` |
| All database calls | `packages/api/src/<area>/` |
| Text and formatters | `packages/i18n/locales/{bn,en}/*.json`, `packages/i18n/src/` |
| Shared UI and tokens | `packages/ui/src/` |
| Database types, Zod schemas | `packages/types/src/`, `packages/validation/src/` |
| Schema, RLS, RPCs | `supabase/migrations/` |
| Database tests (pgTAP) | `supabase/tests/` |
| Edge functions, seeds | `supabase/functions/`, `supabase/seed/` |

Docs: `docs/rules.md` (team rules), `docs/schema.md` (tables), `docs/prd.md` (features), `docs/trd.md` (architecture), `docs/app-flow.md` (screens), `docs/design-system.md`, `docs/team.md` (who owns which path).

## How a request flows

page -> feature component -> `useLiveData` -> function in `packages/api` -> Supabase table or RPC -> RLS decides.

Payments, admin work and email go through `apps/web/app/api`, because they need server secrets.

To understand a feature, follow it in that order:

1. Find the route: `find apps/web/app -path '*<word>*' -name page.tsx`
2. Open the feature component it renders and list its `@pranora/api` imports.
3. Read those functions and note each `.from('table')` and `.rpc('name')`.
4. Find the current SQL: `grep -rln 'function public.<name>' supabase/migrations | sort | tail -1`. Later migrations replace earlier ones, so **only the last definition is live**. Do the same for policies and triggers, and look for a later `drop policy`.
5. Check the matching file in `supabase/tests/`.

Before changing a shared function, type or component, grep `apps/web`, `apps/mobile` and `packages` for every user of it.

## Patterns to reuse

- Session and roles: `useSession()` in `apps/web/hooks/useSession.tsx`.
- Loading data: `useLiveData(load, { empty, sample, deps, requireAuth })` with `<LoadGate>`. `sample` is for demo mode only; never show it to a signed-in user.
- Return address after sign-in: `safeNextPath` and `loginHref` in `apps/web/lib/auth-redirect.ts`.
- Admin API routes: `requireAdmin`, `logAdminAudit` and helpers in `apps/web/lib/adminAuth.ts`. These routes use the service role, which skips RLS, so every check must be in the route or the RPC.
- Text: `t('namespace:path')`. A new namespace must also be registered in `packages/i18n/src/context.tsx`.
- Money, dates, numbers: formatters in `packages/i18n/src/formatters.ts`.

## Rules that are easy to break

- **Remote database.** `apps/web/.env.local` and `apps/mobile/.env` can point at the real Supabase project. Do not run write, load or security tests with them, do not run SQL against it, and never print their values. Use a local database with dummy data.
- **Migrations.** Never edit an existing one. Add `YYYYMMDDHHMMSS_<area>_<description>.sql`, dated after the newest file. A new enum value needs its own migration before anything uses it.
- **Security is in the database.** New tables need RLS, policies and a pgTAP test. `SECURITY DEFINER` functions need a pinned `search_path`, an `auth.uid()` check, and execute revoked from `public` and `anon`. Hiding a button protects nothing.
- **Both languages.** Every string exists in bn and en.
- **Design.** Theme tokens only (`bg-app-card`, `text-content-primary`, ...), no raw hex. Red means emergency or error. Works in dark and light at 360, 768 and 1440 px, 48 px touch targets, one `h1` and one `main` per page.
- **Privacy.** Never log or expose phone numbers, addresses, OTPs, medical data or exact animal locations.
- **Payments** succeed only through server-side validation, never the browser redirect.
- **AI features** never diagnose, name a medicine or dose, or decide an adoption.
- Types changed in `packages/` also affect `apps/mobile`, so typecheck everything.

## Check before finishing

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

`lint` covers web only; `typecheck` covers mobile too. CI runs all four on pull requests.

## Using the other skills here

- Database work: `supabase-postgres-best-practices` and `supabase`.
- React and Next.js: `vercel-react-best-practices`, `vercel-composition-patterns`.
- Interface work: `ui-ux-pro-max`, `frontend-design`, `web-design-guidelines`.

Where they disagree with this file or `docs/rules.md`, the project wins. In particular: keep the existing design tokens and brand instead of inventing a new look, write migrations by hand under the naming rule above instead of iterating on a live database, and check the installed React and Next.js versions before using newer APIs.
