# Super Admin Setup

A super admin manages admins, platform settings, feature flags and the app release. An ordinary admin cannot create or change an admin, and nobody can change their own admin rights. The database enforces this, not only the website.

## Add the first super admin

The app cannot create the first one, so the project owner does it once, by hand.

1. Apply the migrations up to `20261224104000_rescue_superadmin_alerts.sql`.
2. The person signs up on Pranora in the normal way.
3. Open **Supabase Dashboard → SQL Editor**, replace the email address, and run:

```sql
insert into public.user_roles (user_id, role, status, verified_at)
select id, 'superadmin', 'verified', now()
from auth.users
where email = 'person@example.com'
on conflict (user_id, role) do update set status = 'verified', verified_at = now()
returning user_id, role, status;
```

It must return exactly one row. No row means no account has that email.

4. The person signs out, signs in again and opens **Dashboard → Super admin**.

If they signed up by phone and have no email, use `where phone = '8801XXXXXXXXX'` instead.

## After that

- Add a second super admin in **Super admin → Admins**, so that one lost account does not lock everyone out.
- **Create a new admin account** on that page makes an admin with an email and password you choose, without sign-up. The person gets an email that they are an admin. It never holds the password, so give them that yourself and ask them to change it.
- Add and remove all other admins there too. Suspending and removing need a reason. Every change is kept in the audit log.
- Never write a person's email or ID into a migration or the code.

Until the first super admin exists, nobody can change platform settings or admins.

## What the database refuses

| Reason code | Meaning |
|---|---|
| `only_superadmin` | The caller is not an active super admin. This also applies to the service key |
| `cannot_change_self` | Nobody can change their own admin rights or suspend themselves |
| `last_superadmin` | One active super admin must always remain |
| `remove_admin_role_first` | An admin's account cannot be deleted while they hold an admin role |
| `reason_required` | The reason must have 10 to 500 characters |

## If the only super admin loses access

Run the statement above for another person in the SQL Editor. Then the new super admin can remove the old one.
