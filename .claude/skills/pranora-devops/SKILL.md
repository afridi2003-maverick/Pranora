---
name: pranora-devops
description: How Pranora is built, checked and released - pnpm and Turborepo, GitHub Actions, Vercel, Expo EAS, Supabase environments and environment variables. Use when changing CI, build or deployment settings, environment variables or dependencies, or when a build or release fails.
---

# Build and deployment

Never deploy, push migrations or change hosting settings unless the user asks for that exact step.

## Tools

pnpm 12.18.0 (fixed in the root `package.json`), Turborepo, Node 22 in CI.

```bash
pnpm install --frozen-lockfile
pnpm dev:web                 # Next.js on port 3000
pnpm build                   # every workspace with a build script
pnpm --filter web build
```

## CI

- `.github/workflows/ci.yml`: typecheck with lint, tests, browser tests, and build. Runs on pull requests to `main` or `dev`, and on pushes to `main`, `dev` and `tain`.
- `.github/workflows/release.yml`: a `v*.*.*` tag runs the checks and creates a draft GitHub release. **It deploys nothing.**
- CI does not run pgTAP tests, apply migrations or deploy edge functions.

## Where it runs

| Part | Where | Settings |
|---|---|---|
| Web | Vercel, root folder `apps/web`, pranora.com.bd | `apps/web/vercel.json` |
| Database, auth, storage, edge functions | Supabase, Singapore | `supabase/config.toml`, `docs/supabase-setup.md` |
| Mobile | Expo EAS | `apps/mobile/eas.json`, `apps/mobile/app.json` |

Release steps: `docs/release-runbook.md`. Health check: `/api/health`.

## Environment variables

- Names are in `.env.example`; values are never committed. Add a new name there in the same change.
- `NEXT_PUBLIC_*` and `EXPO_PUBLIC_*` are built into the app. Changing one needs a new build.
- Vercel needs the server ones too: `SUPABASE_SERVICE_ROLE_KEY`, `SMTP_*`, `SSLCOMMERZ_*`, `NEXT_PUBLIC_APP_URL`. The runbook lists only some of them.

## Common mistakes

- `vercel.json` sets `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true` in the build command, so every Vercel build shows the demo buttons. Setting the variable in the dashboard does not turn it off.
- `eas.json` holds a placeholder key for production. A store build needs the real public key first.
- Changing the pnpm version in one place. It is in `package.json`, `vercel.json` and both workflows.
- Building without `NEXT_PUBLIC_SUPABASE_URL`: the build passes, but the security policy then allows only a local address.
- Releasing web code before its migration is applied. Migrations go first.
- `npm install` in the repository. Only `pnpm` updates the lockfile correctly.

## Done

- [ ] `pnpm install --frozen-lockfile` and `pnpm build` pass
- [ ] No secret or environment file in `git diff --cached`
- [ ] Report names the steps someone must still do by hand in Vercel, Supabase or Expo
