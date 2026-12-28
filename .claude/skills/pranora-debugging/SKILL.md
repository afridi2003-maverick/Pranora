---
name: pranora-debugging
description: Where to look when something in Pranora is broken - empty lists, permission errors, wrong menu, blocked requests, missing text or build failures. Use when investigating a bug, error message or unexpected behaviour in this repository.
---

# Debugging

Follow the request: page, feature component, `useLiveData`, `packages/api`, table or RPC, RLS. Find the first step whose output is wrong and fix it there.

## Symptom to cause

| Symptom | Look at |
|---|---|
| "Could not load data" in the console | The real error is printed after it. `useLiveData` shows the error state |
| List is empty for one person only | RLS hides rows without an error. Read the last policy on that table |
| Update or delete "works" but changes nothing | RLS blocked it. It returns no rows and no error |
| `42501` | RLS refused an insert, or execute was revoked on the function |
| `PGRST116` | `.single()` found no row. Use `.maybeSingle()` when none is normal |
| `PGRST202` or "function not found" | The migration is not on that database, or a `p_` argument has the wrong name |
| Sample data appears | Demo mode (`isDemo`), or Supabase is not configured. Both make `isLive` false |
| "You cannot open this dashboard" | `user_roles.status` is not `verified`, or `providers.type` is missing: `packages/api/src/auth/dashboards.ts` |
| Dashboard menu missing on a page | The page is not in `components/dashboard/menus.tsx` |
| Sent to login again and again | `isPublicPath` in `packages/api/src/auth/access.ts`, or an expired session |
| Whole feature closed | `feature_flags` or `maintenance_mode` in the app settings |
| A key such as `vendor.title` on the page | Missing from the JSON, or the namespace is not registered in `context.tsx` |
| Class has no effect | The file is outside the folders Tailwind scans |
| Request blocked by the browser | `connect-src` in `apps/web/next.config.mjs` |
| Fixed in SQL, but the bug is still there | A later migration redefines the same function |
| Online payment not offered | `SSLCOMMERZ_*` not set. This is expected locally |

## Reproducing

- As a role without a database: see `pranora-testing`.
- Older findings: `docs/bugs.md`, `bug_report_by_Brehat.md`, `AUDIT_REPORT.md`, `PROBLEMS.md` (mobile). Check the code first, since many are already fixed. `CHANGELOG.md` lists the fixes.
- What changed: `git log -p -- <path>`.

## Common mistakes

- Replacing an error with an empty list or sample data to make the page look right.
- Fixing the web page when mobile uses the same `packages/` function.
- Querying the real project to look at data. Reproduce with dummy data, or ask.
- Weakening a policy to make a query work.

## Done

- [ ] The cause is known and named, not only the symptom
- [ ] A test fails without the fix, where the rule can be tested
- [ ] The same mistake was searched for elsewhere
