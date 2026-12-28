---
name: pranora-testing
description: Which tests exist in Pranora, which ones to run for a given change, and how to check pages in a browser without a real database. Use when writing or running tests, or verifying a change before finishing.
---

# Testing

## What exists

| Kind | Place | Run by `pnpm test` and CI |
|---|---|---|
| Flow and rule tests (`node:test`, no browser, no database) | `tests/e2e/*.e2e.test.ts` | Yes |
| Web helper tests | `apps/web/lib/__tests__/` | Yes |
| Validation tests | `packages/validation/src/__tests__/` | Yes |
| Shared package tests | `packages/api/src/**/__tests__/` | Yes |
| Browser tests: sign in, role choice, phone login, header links | `tests/browser/*.test.ts` | CI yes, `pnpm test` no: `pnpm test:browser` |
| Database tests (pgTAP) | `supabase/tests/` | **No**, need a local Supabase |

The browser tests use `playwright-core` with the Chrome on the computer. The Maestro tests that `docs/rules.md` mentions do not exist.

## Run only what the change touches

| Changed | Run |
|---|---|
| Text | `node --experimental-strip-types --test tests/e2e/i18n-parity.e2e.test.ts` |
| Doctor, shop or rescuer rules and menus | `node --experimental-strip-types --test tests/e2e/work-dashboards.e2e.test.ts` |
| `smtp.ts`, `local-auth-store.ts` | `node --experimental-strip-types --test "apps/web/lib/__tests__/*.test.ts"` |
| Zod schemas | `node --experimental-strip-types --test "packages/validation/src/__tests__/*.test.ts"` |
| Login, sign up, `useSession`, dashboard roles, header | `pnpm test:browser` (about a minute; needs Chrome and a free port 3000) |
| One web page | `pnpm --filter web typecheck` |
| Anything in `packages/` | `pnpm typecheck` |
| SQL | `supabase test db` |

Before a pull request: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm --filter web build`. Lint has 0 errors and 0 warnings; keep it that way.

## Writing a test

- Import source files by relative path with the `.ts` ending. Node runs them directly, so a file that imports React or `@pranora/*` will not load. Put the rule in a plain file first.
- A `*.test.ts` file in one of the folders above runs by itself. A new folder must be added to `SUITES` in `tests/e2e/runner.ts`.

## Checking a page in a browser

Sample data is enough for most pages: use a demo account. To act as a signed-in person with a role, use the local stand-in for Supabase. Both, plus a Playwright example: [references/browser-check.md](references/browser-check.md).

## Common mistakes

- Starting `next build` while `next dev` runs. They share `apps/web/.next`.
- Testing with an environment file that points at the real project.
- Reporting "tests pass" for a database change when only `pnpm test` ran.
- Leaving test files in `apps/web/public`, or a changed `next-env.d.ts`, in the commit.

## Done

- [ ] The related tests ran, and their result is reported as it was
- [ ] Changed pages were opened at 360, 768 and 1440 px, bn and en, dark and light
- [ ] Anything not run is named
