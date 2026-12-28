-- ============================================================
-- pgTAP tests for DB-6: RLS Framework & Core Table Security
-- ============================================================

begin;
select plan(16);

-- 1. Verify helper functions exist
select has_function('public', 'has_role', array['user_role'], 'has_role(user_role) exists');
select has_function('public', 'has_role', array['uuid', 'user_role'], 'has_role(uuid, user_role) exists');
select has_function('public', 'is_admin', array[]::text[], 'is_admin() exists');
select has_function('public', 'is_admin', array['uuid'], 'is_admin(uuid) exists');

-- 2. Verify RLS is enabled on all core tables
select ok((select relrowsecurity from pg_class where oid = 'public.profiles'::regclass), 'RLS is active on profiles');
select ok((select relrowsecurity from pg_class where oid = 'public.user_roles'::regclass), 'RLS is active on user_roles');
select ok((select relrowsecurity from pg_class where oid = 'public.addresses'::regclass), 'RLS is active on addresses');
select ok((select relrowsecurity from pg_class where oid = 'public.rescuer_profiles'::regclass), 'RLS is active on rescuer_profiles');
select ok((select relrowsecurity from pg_class where oid = 'public.app_config'::regclass), 'RLS is active on app_config');
select ok((select relrowsecurity from pg_class where oid = 'public.divisions'::regclass), 'RLS is active on divisions');
select ok((select relrowsecurity from pg_class where oid = 'public.districts'::regclass), 'RLS is active on districts');
select ok((select relrowsecurity from pg_class where oid = 'public.upazilas'::regclass), 'RLS is active on upazilas');

-- 3. Verify key security policies exist
select isnt_empty(
  $$ select 1 from pg_policies where schemaname = 'public' and tablename = 'profiles' and policyname = 'profiles: select own or admin' $$,
  'Policy profiles select own or admin exists'
);
select isnt_empty(
  $$ select 1 from pg_policies where schemaname = 'public' and tablename = 'user_roles' and policyname = 'user_roles: select own or admin' $$,
  'Policy user_roles select own or admin exists'
);
select isnt_empty(
  $$ select 1 from pg_policies where schemaname = 'public' and tablename = 'user_roles' and policyname = 'user_roles: update admin only' $$,
  'Policy user_roles update admin only exists'
);
select policy_cmd_is('public', 'app_config', 'app_config: superadmin update', 'UPDATE', 'Only a super admin policy covers changing app_config');

select * from finish();
rollback;
