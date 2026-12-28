---
name: pranora-security
description: Who may do and see what in Pranora, and where it is enforced. Use when touching sign-in, sessions, roles, admin rights, personal or medical data, file storage, secrets or security headers, and when reviewing a change for access problems.
---

# Auth and security

## Where access is decided

1. **Database**: RLS policies, guard triggers and RPC checks. This is the real protection.
2. **API routes**: `requireAuth`, `requireAdmin`, `requireSuperAdmin` in `apps/web/lib/adminAuth.ts`.
3. **Interface**: `RoleGate`, and `isPublicPath` in `packages/api/src/auth/access.ts`, which lists the pages open without an account. Convenience only.

There is no Next.js middleware, so page HTML is never protected. Never put private data in it.

## Roles

- Table `user_roles` (`user_id`, `role`, `status`). A person can hold several. Only `verified` counts.
- Values: `owner`, `rescuer`, `shelter`, `adoption_lister`, `vet`, `provider`, `admin`, `superadmin`.
- A provider's dashboard depends on `providers.type`: `packages/api/src/auth/dashboards.ts`.
- Blocked or suspended accounts lose admin rights even with a verified role.
- Only a super admin changes admins. Nobody changes their own rights and one super admin always stays: `docs/superadmin-setup.md`.

## Private data

| Data | Who may see it |
|---|---|
| Exact rescue place, reporter's phone | The assigned rescuer and authorised staff |
| Lost and found | Everyone, through `lost_found_board`: about 1 km, no phone |
| Adoption place | District and upazila only |
| Medical records, vaccines, prescriptions | The owner, and a verified vet while `can_treat_pet` allows it |
| Customer's phone and address on an order | That shop |

- Never log phone numbers, addresses, one-time codes, medical data or tokens. Never copy them into notifications.
- Audit entries go through `hidePersonalData` in `lib/adminAudit.ts` before they are shown.
- Private buckets: `medical`, `documents`, `rescue-media`, `call-recordings`. Give signed links only.
- `storePhotos` uploads to `photos`, which is public. Never use it for medical files or identity documents.
- Call recording stays off without consent from both people.

## Secrets

- `SUPABASE_SERVICE_ROLE_KEY`, `SSLCOMMERZ_*`, `SMTP_PASS` and `SMS_API_KEY` stay on the server: API routes and edge functions, never client components or `apps/mobile`. `docs/rules.md` says edge functions only; the admin routes use the service role too.
- `NEXT_PUBLIC_*` and `EXPO_PUBLIC_*` are visible to everyone.
- Environment files may point at the real project. Never print their values.

## Common mistakes

- Hiding a button and calling the action protected.
- A redirect target taken from the address. Use `safeNextPath` in `lib/auth-redirect.ts`.
- Changing one Content-Security-Policy and expecting it to be the only header source: `next.config.mjs` and `vercel.json` both set headers.
- A new outside service blocked by `connect-src` in `next.config.mjs`. Add that one address, not a wildcard.

## Done

- [ ] Tried as the owner, another person, the wrong role and signed out
- [ ] The rule exists in SQL or the route, not only in the interface
- [ ] New columns with personal data are not in a public view or `select('*')`
