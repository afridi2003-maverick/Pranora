---
name: pranora-git
description: Branch, commit, merge and ownership rules for the Pranora team. Use when committing, pushing, merging main, resolving conflicts, preparing a pull request, or deciding whether a file belongs to another team member.
---

# Git

Repository: `afridi2003-maverick/Pranora`. Five people, one branch each.

## Branches

- Work on your own branch and open the pull request to **`main`**. Never push to `main`.
- `docs/rules.md` and `docs/team.md` describe a `dev` branch. It does not exist on GitHub.
- Existing branches: `afridi`, `brihoth`, `tain`, `zihad`, `zimia`.
- Commit, push or open a pull request only when the user asks. Use the identity already in `git config`; do not change it.

## Commits

Conventional Commits with an area:

```
feat(dashboard): show the doctor, vendor and rescuer sections on their pages
fix(shop): sell only from verified shops and keep phones out of notifications
```

Types: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`. Keep a pull request under about 400 changed lines where possible.

## Who owns what

Read `docs/team.md` section 2 before editing outside the task. In short:

| Area | Owner |
|---|---|
| Docs, `packages/ui`, `packages/i18n`, pets, health, services, AI, tips | Zihad |
| CI, core database, auth, notifications, payments, admin, training | Afridi |
| Map, clinics, emergency, grooming, boarding, reviews | Zimia |
| Rescue, adoption, lost and found, shop | Brehat |
| Booking, provider, shelter, calls, pet taxi | Tain |

The user's own instructions win over this table. Shared files get small additions only, and the summary names them: root configs, `AppShell.tsx`, `common.json`, `docs/schema.md`, `components/dashboard/`.

## Merging main

1. Commit your own work first. Never discard, reset or overwrite uncommitted work.
2. `git fetch origin`, then `git merge origin/main`.
3. In a conflict in a shared file, keep main's version and add your part again.
4. If main has a newer migration, rename your unmerged one so it is dated later.
5. Run `pnpm typecheck` and `pnpm test`.

## Common mistakes

- Formatting a whole folder. There is no Prettier config, so this rewrites other people's files. Format only your own, with `npx prettier --write --single-quote --print-width 100 --trailing-comma es5 <files>`.
- Committing `next-env.d.ts`, `.env*`, or temporary files in `apps/web/public`.
- `git add -A` without reading `git status`.

## Done

- [ ] `git diff --cached --name-only` lists only files that belong to the task
- [ ] Commit author and branch are right
- [ ] The summary lists shared files, migrations and anything not tested
