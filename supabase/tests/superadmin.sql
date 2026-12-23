-- ============================================================
-- Super admin rules. Every way to gain or remove admin rights is tried by the
-- wrong person first, then by the right one.
-- ============================================================

begin;

select no_plan();

-- 01 customer, 02 admin, 03 another admin, 04 super admin, 05 second super admin
insert into auth.users (id) select ('5a000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n;
insert into public.profiles (id)
  select ('5a000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 5) n
on conflict (id) do nothing;

insert into public.user_roles (user_id, role, status) values
  ('5a000000-0000-0000-0000-000000000002', 'admin', 'verified'),
  ('5a000000-0000-0000-0000-000000000003', 'admin', 'verified'),
  ('5a000000-0000-0000-0000-000000000004', 'superadmin', 'verified'),
  ('5a000000-0000-0000-0000-000000000005', 'superadmin', 'verified');

create function pg_temp.act_as(p_user text, p_role text default 'authenticated') returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', p_role)::text, true),
         set_config('request.jwt.claim.sub', coalesce(p_user, ''), true),
         set_config('request.jwt.claim.role', p_role, true),
         set_config('role', p_role, true);
$$;
create function pg_temp.u(n int) returns uuid language sql immutable as $$
  select ('5a000000-0000-0000-0000-00000000000' || n)::uuid;
$$;
grant execute on function pg_temp.act_as(text, text), pg_temp.u(int) to public;

-- ------------------------------------------------------------
-- A customer
-- ------------------------------------------------------------
select pg_temp.act_as('5a000000-0000-0000-0000-000000000001');

select ok(not public.is_admin(), 'customer is not an admin');
select ok(not public.is_superadmin(), 'customer is not a super admin');
select throws_ok($$insert into public.user_roles (user_id, role, status) values (pg_temp.u(1), 'superadmin', 'pending')$$,
  '42501', null, 'customer cannot request superadmin');
select throws_ok($$insert into public.user_roles (user_id, role, status) values (pg_temp.u(1), 'admin', 'pending')$$,
  '42501', null, 'customer cannot request admin');
select throws_ok($$insert into public.user_roles (user_id, role, status) values (pg_temp.u(1), 'superadmin', 'verified')$$,
  '42501', null, 'customer cannot take superadmin');
select throws_ok($$select public.change_admin_role(pg_temp.u(1), 'superadmin', 'grant', 'I would like to be one')$$,
  '42501', 'only_superadmin', 'customer cannot use change_admin_role');
select throws_ok($$select public.set_admin_account_status(pg_temp.u(4), 'suspended', 'because I want to')$$,
  '42501', 'only_superadmin', 'customer cannot suspend an admin');
select throws_ok($$select public.get_superadmin_overview()$$,
  '42501', 'only_superadmin', 'customer cannot read the overview');
select is((select count(*)::int from public.audit_logs), 0, 'customer cannot read the audit log');
select is((select count(*)::int from public.user_roles where role in ('admin', 'superadmin')), 0,
  'customer cannot see who the admins are');
select lives_ok($$insert into public.user_roles (user_id, role, status) values (pg_temp.u(1), 'rescuer', 'pending')$$,
  'customer can still request an ordinary role');

-- ------------------------------------------------------------
-- An admin
-- ------------------------------------------------------------
select pg_temp.act_as('5a000000-0000-0000-0000-000000000002');

select ok(public.is_admin(), 'admin is an admin');
select ok(not public.is_superadmin(), 'admin is not a super admin');
select throws_ok($$insert into public.user_roles (user_id, role, status) values (pg_temp.u(1), 'admin', 'verified')$$,
  '42501', null, 'admin cannot create an admin');
select throws_ok($$insert into public.user_roles (user_id, role, status) values (pg_temp.u(1), 'superadmin', 'verified')$$,
  '42501', null, 'admin cannot create a super admin');
select throws_ok($$insert into public.user_roles (user_id, role, status) values (pg_temp.u(2), 'superadmin', 'verified')$$,
  '42501', null, 'admin cannot raise their own role');
select throws_ok($$update public.user_roles set role = 'superadmin' where user_id = pg_temp.u(1) and role = 'rescuer'$$,
  '42501', null, 'admin cannot turn a request into superadmin');
select throws_ok($$select public.change_admin_role(pg_temp.u(1), 'admin', 'grant', 'They work with us now')$$,
  '42501', 'only_superadmin', 'admin cannot use change_admin_role');
select throws_ok($$select public.get_superadmin_overview()$$,
  '42501', 'only_superadmin', 'admin cannot read the super admin overview');

delete from public.user_roles where user_id in (pg_temp.u(3), pg_temp.u(4)) and role in ('admin', 'superadmin');
update public.user_roles set status = 'suspended' where user_id = pg_temp.u(3) and role = 'admin';
select throws_ok($$update public.profiles set account_status = 'suspended' where id = pg_temp.u(3)$$,
  '42501', 'only_superadmin', 'admin cannot suspend another admin');
select throws_ok($$update public.profiles set is_blocked = true where id = pg_temp.u(4)$$,
  '42501', 'only_superadmin', 'admin cannot block a super admin');
select throws_ok($$update public.profiles set full_name = 'Changed' where id = pg_temp.u(4)$$,
  '42501', 'only_superadmin', 'admin cannot edit a super admin');
select throws_ok($$delete from public.profiles where id = pg_temp.u(3)$$,
  '42501', 'remove_admin_role_first', 'admin cannot delete another admin');

update public.app_settings set value = '{"enabled": true}' where key = 'maintenance_mode';
select is((select (value ->> 'enabled')::boolean from public.app_settings where key = 'maintenance_mode'), false,
  'admin cannot change platform settings');
select throws_ok($$insert into public.app_settings (key, value) values ('sneaky', '{}')$$,
  '42501', null, 'admin cannot add platform settings');
select throws_ok($$select public.update_app_release_config('in_progress', 'v9')$$,
  '42501', 'only_superadmin', 'admin cannot change the app release');

select lives_ok($$update public.user_roles set status = 'verified' where user_id = pg_temp.u(1) and role = 'rescuer'$$,
  'admin can still verify an ordinary role');
select is((select status::text from public.user_roles where user_id = pg_temp.u(1) and role = 'rescuer'), 'verified',
  'the ordinary role was verified');
select lives_ok($$update public.profiles set account_status = 'suspended' where id = pg_temp.u(1)$$,
  'admin can still suspend a customer');
select lives_ok($$update public.profiles set account_status = 'active' where id = pg_temp.u(1)$$,
  'admin can still restore a customer');
select lives_ok($$update public.profiles set full_name = 'My own name' where id = pg_temp.u(2)$$,
  'admin can still edit their own name');
select throws_ok($$delete from public.audit_logs$$, '42501', null, 'admin cannot delete the audit log');

-- ------------------------------------------------------------
-- The service key, which skips row level security
-- ------------------------------------------------------------
select pg_temp.act_as(null, 'service_role');

select throws_ok($$insert into public.user_roles (user_id, role, status) values (pg_temp.u(1), 'admin', 'verified')$$,
  '42501', 'only_superadmin', 'service key cannot create an admin');
select throws_ok($$delete from public.user_roles where user_id = pg_temp.u(3) and role = 'admin'$$,
  '42501', 'only_superadmin', 'service key cannot remove an admin');
select throws_ok($$update public.profiles set account_status = 'blocked' where id = pg_temp.u(3)$$,
  '42501', 'only_superadmin', 'service key cannot block an admin');
select lives_ok($$update public.profiles set account_status = 'active' where id = pg_temp.u(1)$$,
  'service key can still change a customer');
select throws_ok($$update public.audit_logs set action = 'x'$$, '42501', null,
  'service key cannot rewrite the audit log');

-- ------------------------------------------------------------
-- A super admin
-- ------------------------------------------------------------
select pg_temp.act_as('5a000000-0000-0000-0000-000000000004');

select ok(public.is_superadmin(), 'super admin is a super admin');
select ok(public.is_admin(), 'super admin also has admin rights');
select throws_ok($$select public.change_admin_role(pg_temp.u(1), 'admin', 'grant', 'short')$$,
  '22023', 'reason_required', 'a real reason is required');
select lives_ok($$select public.change_admin_role(pg_temp.u(1), 'admin', 'grant', 'Joined the support team')$$,
  'super admin can add an admin');
select is((select new_data ->> 'reason' from public.audit_logs where action = 'ADMIN_ROLE_GRANT' and record_id = pg_temp.u(1)),
  'Joined the support team', 'the reason is in the audit log');
select lives_ok($$select public.change_admin_role(pg_temp.u(1), 'admin', 'remove', 'Left the support team')$$,
  'super admin can remove an admin');
select throws_ok($$select public.change_admin_role(pg_temp.u(1), 'vet', 'grant', 'Wrong tool for this')$$,
  '22023', 'invalid_role', 'only admin roles can be changed this way');
select throws_ok($$select public.change_admin_role(pg_temp.u(4), 'superadmin', 'remove', 'Leaving the company')$$,
  '42501', 'cannot_change_self', 'super admin cannot change their own rights');
select throws_ok($$select public.set_admin_account_status(pg_temp.u(4), 'suspended', 'Leaving the company')$$,
  '42501', 'cannot_change_self', 'super admin cannot suspend themselves');
select throws_ok($$update public.profiles set account_status = 'suspended' where id = pg_temp.u(3)$$,
  '42501', 'only_superadmin', 'an admin cannot be suspended without giving a reason');
select lives_ok($$select public.set_admin_account_status(pg_temp.u(3), 'suspended', 'Under investigation')$$,
  'super admin can suspend an admin');
select lives_ok($$update public.app_settings set value = value || '{"enabled": false}' where key = 'maintenance_mode'$$,
  'super admin can change platform settings');
select lives_ok($$select public.update_app_release_config('in_progress', 'v2')$$,
  'super admin can save the app release');
select ok((public.get_superadmin_overview() ->> 'users')::int >= 5, 'super admin can read the overview');

-- A suspended admin loses access straight away
select pg_temp.act_as('5a000000-0000-0000-0000-000000000003');
select ok(not public.is_admin(), 'a suspended admin has no admin rights');

-- ------------------------------------------------------------
-- The last super admin
-- ------------------------------------------------------------
select pg_temp.act_as('5a000000-0000-0000-0000-000000000004');
select lives_ok($$select public.set_admin_account_status(pg_temp.u(5), 'suspended', 'Under investigation')$$,
  'one of two super admins can be suspended');

select pg_temp.act_as('5a000000-0000-0000-0000-000000000005');
select throws_ok($$select public.change_admin_role(pg_temp.u(4), 'superadmin', 'remove', 'Getting my revenge')$$,
  '42501', 'only_superadmin', 'a suspended super admin cannot act');

-- Back to the database owner: even here the last one is kept
select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true),
       set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', '', true);
select throws_ok($$delete from public.user_roles where user_id = pg_temp.u(4) and role = 'superadmin'$$,
  '42501', 'last_superadmin', 'the last super admin cannot be removed');
select throws_ok($$update public.user_roles set status = 'suspended' where user_id = pg_temp.u(4) and role = 'superadmin'$$,
  '42501', 'last_superadmin', 'the last super admin role cannot be suspended');
select throws_ok($$update public.profiles set account_status = 'suspended' where id = pg_temp.u(4)$$,
  '42501', 'last_superadmin', 'the last super admin account cannot be suspended');
select throws_ok($$delete from auth.users where id = pg_temp.u(4)$$,
  '42501', 'remove_admin_role_first', 'the last super admin account cannot be deleted');

-- ------------------------------------------------------------
-- Permissions on the functions themselves
-- ------------------------------------------------------------
select ok(not has_function_privilege('anon', 'public.change_admin_role(uuid, public.user_role, text, text)', 'execute'),
  'visitors cannot call change_admin_role');
select ok(not has_function_privilege('anon', 'public.set_admin_account_status(uuid, text, text)', 'execute'),
  'visitors cannot call set_admin_account_status');
select ok(not has_function_privilege('anon', 'public.get_superadmin_overview()', 'execute'),
  'visitors cannot call get_superadmin_overview');
select ok(not has_function_privilege('authenticated', 'public.active_account_has_role(uuid, public.user_role[])', 'execute'),
  'nobody can look up who holds a role');

select * from finish();
rollback;
