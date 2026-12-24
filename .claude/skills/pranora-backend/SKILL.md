---
name: pranora-backend
description: Conventions for server code - Next.js route handlers in apps/web/app/api and Supabase edge functions. Use when adding or changing an API route, admin action, email, SMS, reminder job or anything that needs a server secret.
---

# Server code

Most features need no server code: the browser calls Supabase and RLS decides. Write a route only for a server secret, the service role or a callback from outside.

## Where things go

| Need | Place |
|---|---|
| Admin and super admin | `apps/web/app/api/admin/`, `apps/web/app/api/superadmin/` |
| Sign-up, email check, payments, settings, health | `apps/web/app/api/{auth,email,payments,settings,health}/` |
| Who is calling, paging, errors | `apps/web/lib/adminAuth.ts` |
| Limits on repeated requests | `takeRequestSlot` in `apps/web/lib/rateLimit.ts` |
| Email | `apps/web/lib/smtp.ts`, `apps/web/lib/verificationEmail.ts` |
| Edge functions (Deno) | `supabase/functions/{rescue-alert,send-email,send-reminders,send-sms}/index.ts` |

Scheduled in the database with `pg_cron`: reminders every 15 minutes, rescue escalation every 5.

## A route handler

```ts
const ctx = await requireAdmin(req);          // or requireAuth, requireSuperAdmin
if (ctx instanceof NextResponse) return ctx;  // 401 or 403
const { id } = await context.params;          // params is a Promise in Next.js 15
if (!isUuid(id)) return badRequest('Invalid user ID.');
const body = await readJsonObject(req);
```

- Check the whole request before changing anything.
- `ctx.supabaseAdmin` skips RLS, so the route must do every check itself. `ctx.asUser` acts as the admin, so the database checks too.
- Changes to admins go through `ctx.asUser`: the database refuses them for the service key as well.
- After a change, call `logAdminAudit(ctx, action, table, id, before, after)`. New action names also go in `AUDIT_ACTIONS` in `lib/adminAudit.ts`.
- Lists: `readPaging` and `sanitizeSearch`.
- Errors: `badRequest(...)` for the caller, `serverError(context, cause)` to log the cause and return a plain message, `adminChangeError` for refusals by the database.

## Edge functions

- They use Deno: `Deno.env.get` and URL imports. `pnpm typecheck` and `pnpm lint` do not cover them.
- `send-sms` accepts only the service role key or `SEND_SMS_HOOK_SECRET`. Keep that check, and never log the code or message.
- Report success only when the gateway accepted the message.

## Common mistakes

- Importing `lib/adminAuth.ts` from a client component. It reads the service role key.
- Returning `error.message` from Supabase to the caller.
- Reading `x-forwarded-for` directly. Use `getClientIp(req)`.
- Writing validation again in a route when `packages/validation` has the schema.

## Done

- [ ] No token gives 401, wrong role gives 403, bad input gives 400
- [ ] Nothing private in logs or error text
- [ ] No real SMS, email or payment was sent while testing
- [ ] New variables are in `.env.example`, name only
