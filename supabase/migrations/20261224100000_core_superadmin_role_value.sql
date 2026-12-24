-- PostgreSQL cannot use a new enum value in the transaction that adds it,
-- so this file only adds it. The next migration starts using it.
alter type public.user_role add value if not exists 'superadmin';
