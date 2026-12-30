---
name: pranora-database
description: Project rules for the Postgres schema, migrations, RLS policies, RPCs and pgTAP tests in supabase/. Use when reading or changing a table, policy, trigger, function, index, storage bucket or seed, or when finding which SQL definition is live.
---

# Database

Supabase, Postgres 15, PostGIS. For general Postgres advice use `supabase-postgres-best-practices`.

## Where things go

- Migrations: `supabase/migrations/YYYYMMDDHHMMSS_<area>_<description>.sql`
- pgTAP tests: `supabase/tests/*.sql`
- Seeds: `supabase/seed/`
- Ports, buckets, auth settings: `supabase/config.toml`
- Written schema: `docs/schema.md`

## Find the live definition

Functions and policies are redefined by later migrations. Only the last one counts:

```bash
grep -rlE "function public\.create_shop_order\b" supabase/migrations | sort | tail -1
grep -rn "on public.products" supabase/migrations     # policies; look for a later drop policy
```

## Changing it

- Ask before adding a migration. Never edit one that exists.
- Date the file after the newest one on `main`.
- To change a function, copy its **last** definition and edit that. An older copy brings back fixed bugs.
- A new enum value needs its own migration, before the one that uses it.
- Templates for a table, an RPC and a test: [references/templates.md](references/templates.md).

## Conventions

- Every table has RLS. Policy names read `"products: provider manage own"`.
- `security definer` functions need `set search_path = public`, a check on `auth.uid()`, and `revoke all ... from public, anon`. Then grant to `authenticated`.
- Functions that use PostGIS (`st_*`, `geography`) need `set search_path = public, extensions`, because the extension is to move to `extensions`. Do not write `public.` before its names.
- Write the check so a signed-out caller fails: `if v_uid is null then raise`. `if not (owner = auth.uid())` is NULL for them and lets them through.
- Role checks: `has_role('vet')`, `is_admin()`, `is_superadmin()`. Use `can_treat_pet(pet_id)` for a vet and a patient.
- Prices, totals, stock, payment status and earnings are worked out in SQL, never taken from the caller.
- Money is `numeric(10,2)`, times are `timestamptz`. A day means Asia/Dhaka.
- Places: `geography(Point, 4326)` and `ST_MakePoint(lng, lat)`, longitude first.

## Commands (local only, need Docker and the Supabase CLI)

```bash
supabase start
supabase db reset     # all migrations and seeds
supabase test db      # pgTAP
pnpm db:types         # regenerate packages/types
```

## Common mistakes

- Running SQL or `supabase db push` against the linked project. It may be production.
- Saying a migration works because it was read. If Docker or the CLI is missing, say it was not run.
- `update ... where` on a table with a guard trigger, without reading the trigger first.

## Done

- [ ] pgTAP test covers the owner, another person, a signed-out visitor and the wrong role
- [ ] `docs/schema.md` updated, types regenerated
- [ ] Report says whether the migration ran on a local database
