---
name: pranora-frontend
description: How web pages and components are built in apps/web. Use when adding or changing a Next.js page, feature component, dashboard, menu, form or demo account in this repository, or when styling anything there.
---

# Web frontend

Next.js 15 App Router, React 18, Tailwind 3, `@pranora/ui`. Nearly every page is a client component.

## Where things go

| Need | Place |
|---|---|
| Route | `apps/web/app/[locale]/<route>/page.tsx`: thin, renders one feature component |
| Feature UI | `apps/web/features/<feature>/PascalCase.tsx`, exported from its `index.ts` |
| Dashboard frame, menus, headings, tabs | `apps/web/components/dashboard/` |
| Page chrome, sign-in redirect, menu choice | `apps/web/components/AppShell.tsx` |
| Session, roles, demo accounts | `apps/web/hooks/useSession.tsx` |
| Buttons, inputs, modal, icons | `@pranora/ui`; icons are re-exported in `packages/ui/src/index.ts` |
| Colours and theme values | `apps/web/app/globals.css`, named in `apps/web/tailwind.config.ts` |

## Data

- Load with `useLiveData(load, { empty, sample, deps, requireAuth })` and wrap the result in `<LoadGate state={...}>`. It gives the loading, signed-out and error states.
- `load` calls a function from `@pranora/api`. Components do not call `supabase.from()` themselves.
- `/api/admin` and `/api/superadmin` are called with `authFetch` from `useSession()`.
- `sample` shows only in demo mode. A failed live request stays an error; never fall back to samples.

## Demo mode

- Six demo accounts: `DEMO_ROLES` in `useSession.tsx`. Login shows them only when `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true`.
- Demo data that changes lives in `lib/demoWork.ts` (doctor, shop, rescuer) and `lib/demoAdmin.ts` (admin).
- In a handler, call the API only `if (isLive)`; otherwise change the demo data. A demo sends nothing to the server.

## Dashboard pages

- `AppShell` adds the frame and `<main>`, so a page inside a dashboard must not add its own.
- Order: `PageHeading`, `FilterTabs`, then the list. On an overview: urgent work, today, then `StatCard` totals.
- Menu entries are in `components/dashboard/menus.tsx`. `workRolesForPage()` reads them, so adding a link there also gives the page its menu.
- `/shop`, `/rescue/lost-found` and `/rescue/report` are public. Visitors must see them without a menu; use `useWorkRole()` to tell the two apart.
- Which role opens which dashboard: `packages/api/src/auth/dashboards.ts`, shared with the app.

## Style

- Theme classes only: `bg-app-card`, `bg-app-elevated`, `text-content-primary`, `text-content-secondary`, `text-accent`, `border-stroke-subtle`, `danger`, `warning`. No raw hex.
- Red (`danger`, `emergency`) is for emergencies, errors and deleting.
- Icons come from `@pranora/ui`, not emoji. If one is missing, export it there.
- Tap targets `min-h-[48px]`, body text `text-base`, every field has a label.

## Common mistakes

- Tailwind scans only `app/`, `components/`, `features/` and `packages/ui/src`. A class name written in `lib/` or `hooks/` gets no CSS.
- Building a link without the language. Use `/${locale}/...`.
- Editing a shared dashboard component for one role. All six dashboards use it.
- `cd` or globbing on `app/[locale]`: the brackets are a pattern. Quote it, or use `-LiteralPath` in PowerShell.

## Done

- [ ] One `<h1>` and one `<main>`; no sideways scroll at 360, 768 and 1440 px
- [ ] Works in bn and en, dark and light
- [ ] Loading, empty, error and signed-out states shown
- [ ] Demo works and sends nothing; signed-in people never see samples
- [ ] `pnpm --filter web typecheck` and `pnpm lint` pass
