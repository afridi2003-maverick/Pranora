# Pranora

Pet care platform for Bangladesh: adoption, rescue, vet booking and a pet shop. Bangla first, English second.
pnpm + Turborepo, strict TypeScript. Next.js web, Expo mobile, Supabase backend.

## Commands

```bash
pnpm dev:web                  # http://localhost:3000
pnpm typecheck                # all packages, mobile too
pnpm lint                     # web only
pnpm test                     # flow and unit tests, no database needed
pnpm test:browser             # sign in and roles in Chrome, invented accounts
pnpm --filter web build
```

## Folders

- `apps/web`: `app/[locale]` routes, `features` UI, `components`, `hooks`, `lib`, `app/api` server routes
- `apps/mobile`: Expo app
- `apps/styleguide`: design preview
- `packages/api`: database calls · `packages/validation`: Zod schemas · `packages/types`: database types
- `packages/i18n`: bn and en text, formatters · `packages/ui`: shared components
- `supabase`: migrations, pgTAP tests, edge functions, seeds
- `tests/e2e`: flow tests · `docs`: product and team documents

Details are in the `pranora-*` skills. Load the one that fits the task.

## Working rules

- Search before reading; read only the relevant parts.
- Edit in place instead of rewriting files.
- Run only the tests related to the change.
- Keep replies short and do not reprint unchanged code.

## Always

- Environment files may point at the real database. Never test, run SQL or migrate against it, and never print their values.
- Never send real SMS, email or payments.
- Security lives in RLS and RPCs. Hiding a button protects nothing.
- Never edit an existing migration, and ask before adding one.
- Never push to `main`.
