---
name: pranora-docs
description: Which Pranora document covers what, which to update after a change, and which ones are out of date. Use when writing or updating files in docs/, the README, changelog, tracker or project skills, or when looking for a written decision.
---

# Documents

## What is where

| Question | File |
|---|---|
| What the product must do | `docs/prd.md`, source list in `docs/PetCare_BD_Feature_List_Bangla.pdf` |
| Architecture and technical decisions | `docs/trd.md` |
| Screens and navigation | `docs/app-flow.md` |
| Tables, functions, RLS | `docs/schema.md` |
| Colours, type, components | `docs/design-system.md`, `docs/design.md` |
| Team rules | `docs/rules.md`, short version for Cursor in `.cursorrules` |
| People and paths | `docs/team.md` |
| Tasks and plan | `docs/tracker.md`, `docs/schedule.md` |
| Supabase, super admin, maps, release | `docs/supabase-setup.md`, `docs/superadmin-setup.md`, `docs/google-maps-setup.md`, `docs/release-runbook.md` |
| Store listings | `docs/releases/` |

These are long. Search for a heading and read that part only.

## What to update

| Change | Update |
|---|---|
| Migration | `docs/schema.md`, your own section |
| New or moved screen | `docs/app-flow.md` |
| Finished task | Status and owner of **your own rows** in `docs/tracker.md`; never the summary table |
| Bug fix | `CHANGELOG.md`: files, what was wrong, what changed, how it was checked |
| New environment variable | `.env.example` and the setup document that uses it |
| New folder, command or convention | The matching skill in `.claude/skills/`, or `CLAUDE.md` |

Zihad owns `docs/`; add to your own parts and name the file in your summary.

## Where the documents are behind the code

- `docs/rules.md` and `docs/team.md` send pull requests to `dev`. The team uses `main`.
- `docs/rules.md` allows the service role only in edge functions. Admin routes use it too.
- `docs/rules.md` asks for `kebab-case.tsx` files. Components are really named `PascalCase.tsx`.
- `docs/rules.md` lists Playwright and Maestro tests. Only sign in and the header have browser tests; there are no Maestro tests.

When code and a document disagree, trust the code and tell the user. Do not quietly rewrite a team rule.

## Style

- Plain English, short sentences. Commands must run as written.
- No secrets, real phone numbers, or people's emails and ids.
- Write what is true now. Dates and history belong in `CHANGELOG.md`.
- Skills stay under 80 lines and each fact lives in one skill only.

## Done

- [ ] Every path and command in the text exists
- [ ] The same fact is not already in another document
