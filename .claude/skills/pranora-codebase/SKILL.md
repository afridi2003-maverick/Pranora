---
name: pranora-codebase
description: Map of the Pranora repository and how a request travels through it, with a pointer to the right skill for each area. Use when exploring, explaining or planning across several areas, or when asked where something lives or how a feature works.
---

# Pranora map

This map can go out of date. Check that a path exists before relying on it, and fix this file when it is wrong.

## Which skill

| Working on | Load |
|---|---|
| Web pages, components, dashboards, demo accounts | `pranora-frontend` |
| Expo app | `pranora-mobile` |
| Visible text, prices, dates | `pranora-i18n` |
| API routes, edge functions, email, SMS | `pranora-backend` |
| `packages/api`, types, Zod schemas | `pranora-api` |
| Migrations, RLS, RPCs, pgTAP | `pranora-database` |
| Roles, sessions, private data, secrets | `pranora-security` |
| Checkout, refunds, earnings, payouts | `pranora-payments` |
| Which tests to run, checking pages | `pranora-testing` |
| Something is broken | `pranora-debugging` |
| Something is slow | `pranora-performance` |
| CI, builds, environment variables, release | `pranora-devops` |
| Commits, branches, ownership | `pranora-git` |
| Files in `docs/` | `pranora-docs` |

## How a request flows

Page, feature component, `useLiveData`, function in `packages/api`, Supabase table or RPC, and then RLS decides.

Payments, admin work and email go through `apps/web/app/api`, because they need server secrets.

## To understand a feature

1. Find the route: `find apps/web/app -path '*<word>*' -name page.tsx`
2. Open the feature component it renders and list its `@pranora/api` imports.
3. Read those functions and note each `.from('table')` and `.rpc('name')`.
4. Find the live SQL for them, as `pranora-database` describes.
5. Check the matching file in `supabase/tests/`.

The same feature usually has a folder with the same name in `apps/web/features`, `apps/mobile/features`, `packages/api/src`, `packages/validation/src` and `packages/i18n/locales`.

## Product rules no other skill covers

- The emergency button is always reachable on Home and Map.
- Only verified providers are public. Map results are also shown as a list.
- AI may list possible causes. It never confirms a diagnosis, recommends a medicine, gives a dose or decides an adoption.
- People decide adoptions; only vets write medical records.

## Third-party skills

Sources and versions: `.claude/skills/SOURCES.md`. Where one disagrees with a `pranora-*` skill, the project wins: keep the existing design tokens and brand, write migrations by hand instead of trying them on a live database, and check the installed React and Next.js versions before using newer features.
